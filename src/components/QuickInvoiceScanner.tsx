import React, { useState, useRef, useEffect } from 'react';
import { Camera, Upload, QrCode, Sparkles, X, Check, Loader2, Image as ImageIcon, AlertCircle, RefreshCw, CheckCircle2 } from 'lucide-react';
import jsQR from 'jsqr';
import { parseNFeQRCode } from '../lib/nfeParser';

// Multi-resolution, multi-angle, and contrast-enhanced QR scanner for jsQR
function tryScanImageData(imageData: ImageData): string | null {
  let code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'dontInvert' });
  if (code && code.data && code.data.trim()) return code.data;

  code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'onlyInvert' });
  if (code && code.data && code.data.trim()) return code.data;

  // Thresholding pass for low contrast or shadowed photos
  const d = new Uint8ClampedArray(imageData.data);
  for (let i = 0; i < d.length; i += 4) {
    const avg = (d[i] + d[i + 1] + d[i + 2]) / 3;
    const v = avg > 115 ? 255 : 0;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
  }
  code = jsQR(d, imageData.width, imageData.height, { inversionAttempts: 'dontInvert' });
  if (code && code.data && code.data.trim()) return code.data;

  return null;
}

function tryScanCanvas(cv: HTMLCanvasElement): string | null {
  const ctx = cv.getContext('2d');
  if (!ctx || cv.width === 0 || cv.height === 0) return null;
  try {
    const imgData = ctx.getImageData(0, 0, cv.width, cv.height);
    return tryScanImageData(imgData);
  } catch (e) {
    return null;
  }
}

function rotateCanvas(sourceCv: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  if (degrees === 0) return sourceCv;
  const targetCv = document.createElement('canvas');
  if (degrees === 90 || degrees === 270) {
    targetCv.width = sourceCv.height;
    targetCv.height = sourceCv.width;
  } else {
    targetCv.width = sourceCv.width;
    targetCv.height = sourceCv.height;
  }
  const ctx = targetCv.getContext('2d');
  if (!ctx) return sourceCv;

  ctx.translate(targetCv.width / 2, targetCv.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(sourceCv, -sourceCv.width / 2, -sourceCv.height / 2);
  return targetCv;
}

function cropCanvas(sourceCv: HTMLCanvasElement, x: number, y: number, w: number, h: number): HTMLCanvasElement {
  const targetCv = document.createElement('canvas');
  targetCv.width = Math.max(1, Math.round(w));
  targetCv.height = Math.max(1, Math.round(h));
  const ctx = targetCv.getContext('2d');
  if (ctx) {
    ctx.drawImage(sourceCv, x, y, w, h, 0, 0, targetCv.width, targetCv.height);
  }
  return targetCv;
}

function resizeCanvas(sourceCv: HTMLCanvasElement, maxDim: number): HTMLCanvasElement {
  const maxSrc = Math.max(sourceCv.width, sourceCv.height);
  if (maxSrc <= maxDim) return sourceCv;
  const scale = maxDim / maxSrc;
  const targetCv = document.createElement('canvas');
  targetCv.width = Math.round(sourceCv.width * scale);
  targetCv.height = Math.round(sourceCv.height * scale);
  const ctx = targetCv.getContext('2d');
  if (ctx) {
    ctx.drawImage(sourceCv, 0, 0, targetCv.width, targetCv.height);
  }
  return targetCv;
}

function detectQRCodeFromCanvas(canvas: HTMLCanvasElement): string | null {
  if (!canvas || canvas.width === 0 || canvas.height === 0) return null;

  // Test rotations (0°, 90°, 270°, 180°)
  const rotations = [0, 90, 270, 180];
  // Test resolutions
  const scales = [1600, 1000, 600, 2400];

  for (const rot of rotations) {
    const rotCanvas = rotateCanvas(canvas, rot);

    for (const maxDim of scales) {
      const scaledCanvas = resizeCanvas(rotCanvas, maxDim);

      // 1. Direct scan
      const res1 = tryScanCanvas(scaledCanvas);
      if (res1) return res1;

      // 2. Bottom region scan (QR Code is almost always in the bottom of Brazilian receipts)
      const bottomCv = cropCanvas(
        scaledCanvas,
        0,
        scaledCanvas.height * 0.35,
        scaledCanvas.width,
        scaledCanvas.height * 0.65
      );
      const res2 = tryScanCanvas(bottomCv);
      if (res2) return res2;

      // 3. Center region scan
      const centerCv = cropCanvas(
        scaledCanvas,
        scaledCanvas.width * 0.1,
        scaledCanvas.height * 0.1,
        scaledCanvas.width * 0.8,
        scaledCanvas.height * 0.8
      );
      const res3 = tryScanCanvas(centerCv);
      if (res3) return res3;
    }
  }

  return null;
}

export interface ScannedInvoiceData {
  movementType: 'Entrada' | 'Saída';
  issueDate: string;
  paymentDate: string;
  documentNumber: string;
  partyName: string;
  category: string;
  totalAmount: number;
  paymentMethod: 'Dinheiro' | 'Pix' | 'Boleto' | 'Cartão' | 'Transferência' | 'Cheque';
  notes: string;
  receiptUrl?: string;
}

interface QuickInvoiceScannerProps {
  onScanComplete: (data: ScannedInvoiceData) => void;
  onClose: () => void;
}

export default function QuickInvoiceScanner({ onScanComplete, onClose }: QuickInvoiceScannerProps) {
  const [activeTab, setActiveTab] = useState<'camera' | 'upload' | 'qr'>('camera');
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStep, setProcessingStep] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [qrDetectedNotice, setQrDetectedNotice] = useState<string | null>(null);

  // Camera states
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);

  // QR text state
  const [qrTextInput, setQrTextInput] = useState('');

  // Start camera
  const startCamera = async () => {
    setError(null);
    setQrDetectedNotice(null);
    
    // Stop any existing tracks and clear srcObject before requesting new stream
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    let stream: MediaStream | null = null;

    try {
      // Tentativa 1: câmera traseira (ideal)
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
    } catch (err1) {
      console.warn('Falha ao abrir câmera traseira, tentando câmera padrão:', err1);
      try {
        // Tentativa 2: qualquer câmera disponível
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      } catch (err2: any) {
        console.error('Erro ao acessar a câmera:', err2);
        setError('Não foi possível iniciar a câmera neste dispositivo. Você pode usar as abas "Anexar Foto" ou "Digitar QR Code".');
        setCameraActive(false);
        return;
      }
    }

    if (stream) {
      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch (playErr: any) {
          if (playErr.name !== 'AbortError') {
            console.warn('Câmera reprodução:', playErr);
          }
        }
      }
      setCameraActive(true);
    }
  };

  const stopCamera = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach(track => track.stop());
      setCameraStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (activeTab === 'camera') {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [activeTab]);

  // Loop contínuo de escaneamento em tempo real do QR Code na câmera via jsQR
  useEffect(() => {
    let animId: number;
    let isScanning = true;

    const scanFrame = () => {
      if (isScanning && activeTab === 'camera' && cameraActive && videoRef.current && videoRef.current.readyState === videoRef.current.HAVE_ENOUGH_DATA && !isProcessing && !capturedPreview) {
        const video = videoRef.current;
        const canvas = canvasRef.current || document.createElement('canvas');
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
        const ctx = canvas.getContext('2d');

        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const qrTextFound = detectQRCodeFromCanvas(canvas);

          if (qrTextFound) {
            console.log('QR Code detectado na câmera:', qrTextFound);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            setCapturedPreview(dataUrl);
            setQrDetectedNotice('Código QR detectado com sucesso!');
            processInvoiceData(dataUrl, qrTextFound);
            return;
          }
        }
      }
      if (isScanning && activeTab === 'camera' && cameraActive && !capturedPreview) {
        animId = requestAnimationFrame(scanFrame);
      }
    };

    if (activeTab === 'camera' && cameraActive && !capturedPreview) {
      animId = requestAnimationFrame(scanFrame);
    }

    return () => {
      isScanning = false;
      if (animId) cancelAnimationFrame(animId);
    };
  }, [activeTab, cameraActive, isProcessing, capturedPreview]);

  // Process data locally with zero cost
  const processInvoiceData = async (base64Image?: string, qrText?: string) => {
    if (!qrText || !qrText.trim()) {
      setError('Atenção: Não foi possível identificar o QR Code nesta foto. Aponte a câmera bem de perto para o QR CODE (quadradinho de pontos impresso no final da nota) ou cole o link na aba "Código QR".');
      setIsProcessing(false);
      return;
    }

    setIsProcessing(true);
    setError(null);
    setProcessingStep('Decodificando Nota Fiscal e consultando Receita Federal (BrasilAPI)...');

    try {
      // Parser local NFe com consulta na Receita Federal (BrasilAPI)
      const parsedData = await parseNFeQRCode(qrText);

      setProcessingStep('Dados identificados com sucesso!');
      setTimeout(() => {
        stopCamera();
        onScanComplete(parsedData);
      }, 500);

    } catch (err: any) {
      console.error(err);
      setError('Não foi possível ler as informações automaticamente. Tente aproximar mais a câmera do QR Code.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Capture frame manually from video
  const capturePhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 1280;
    canvas.height = videoRef.current.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setCapturedPreview(dataUrl);

      const qrTextFound = detectQRCodeFromCanvas(canvas);

      if (qrTextFound) {
        setQrDetectedNotice('Código QR identificado na foto!');
        processInvoiceData(dataUrl, qrTextFound);
      } else {
        setError('Nenhum QR Code foi detectado nesta foto. Certifique-se de aproximar a câmera diretamente do QR CODE impresso no rodapé da nota fiscal.');
      }
    }
  };

  // Process File Upload with jsQR decoder
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setQrDetectedNotice(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setCapturedPreview(result);

      // Tenta decodificar QR Code da imagem enviada
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const qrTextFound = detectQRCodeFromCanvas(canvas);

          if (qrTextFound) {
            setQrDetectedNotice('QR Code lido do arquivo de foto!');
            processInvoiceData(result, qrTextFound);
          } else {
            setError('Nenhum QR Code foi encontrado nesta imagem. Escolha uma foto que focalize o QR CODE (código quadrado no rodapé da nota/cupom fiscal).');
          }
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  // Submit QR Code / URL text
  const handleQrSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrTextInput.trim()) return;
    processInvoiceData(undefined, qrTextInput.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-emerald-500/30 w-full max-w-xl max-h-[96vh] overflow-y-auto rounded-3xl p-4 sm:p-6 text-gray-800 dark:text-white shadow-2xl relative space-y-4">
        
        {/* Header */}
        <div className="flex justify-between items-start border-b border-gray-200 dark:border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-emerald-500/20 text-emerald-400 rounded-2xl border border-emerald-500/30 shrink-0">
              <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 animate-pulse" />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-semibold text-gray-800 dark:text-white flex items-center gap-2 leading-tight">
                Escaneamento Rápido de Nota Fiscal
              </h3>
              <p className="text-[11px] sm:text-xs text-emerald-400 font-medium">
                Anexo & Escaneamento Rápido 100% Gratuito (Sem Custos de IA)
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="text-gray-500 dark:text-white/60 hover:text-gray-800 dark:text-white p-2 rounded-xl bg-gray-50 dark:bg-white/5 hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/10 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Selection */}
        <div className="grid grid-cols-3 gap-1.5 p-1.5 bg-gray-50 dark:bg-black/40 rounded-2xl border border-gray-200 dark:border-white/10">
          <button
            onClick={() => {
              setCapturedPreview(null);
              setActiveTab('camera');
            }}
            className={`py-2 px-2 sm:px-3 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
              activeTab === 'camera'
                ? 'bg-emerald-600 text-white shadow-md border border-emerald-500/30'
                : 'text-gray-500 dark:text-white/60 hover:text-gray-800 dark:text-white hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5'
            }`}
          >
            <Camera className="w-4 h-4 shrink-0" />
            <span>Câmera</span>
          </button>

          <button
            onClick={() => {
              setCapturedPreview(null);
              setActiveTab('upload');
            }}
            className={`py-2 px-2 sm:px-3 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
              activeTab === 'upload'
                ? 'bg-emerald-600 text-white shadow-md border border-emerald-500/30'
                : 'text-gray-500 dark:text-white/60 hover:text-gray-800 dark:text-white hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5'
            }`}
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span className="truncate">Anexar Foto</span>
          </button>

          <button
            onClick={() => {
              setCapturedPreview(null);
              setActiveTab('qr');
            }}
            className={`py-2 px-2 sm:px-3 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
              activeTab === 'qr'
                ? 'bg-emerald-600 text-white shadow-md border border-emerald-500/30'
                : 'text-gray-500 dark:text-white/60 hover:text-gray-800 dark:text-white hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/5'
            }`}
          >
            <QrCode className="w-4 h-4 shrink-0" />
            <span className="truncate">Código QR</span>
          </button>
        </div>

        {/* Instructions banner */}
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3 flex items-center gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          <QrCode className="w-5 h-5 text-[#00602B] dark:text-emerald-400 shrink-0" />
          <p className="text-[11px] sm:text-xs">
            <strong className="text-gray-800 dark:text-white">Dica de Enquadramento:</strong> Aponte a câmera diretamente para o <strong className="text-[#00602B] dark:text-emerald-300">QR CODE (código quadrado no rodapé da nota)</strong>.
          </p>
        </div>

        {/* Success QR Alert */}
        {qrDetectedNotice && (
          <div className="p-3.5 bg-emerald-500/20 border border-emerald-500/40 rounded-2xl flex items-center gap-2.5 text-emerald-300 text-xs animate-in fade-in">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <div>
              <p className="font-semibold text-gray-800 dark:text-white">{qrDetectedNotice}</p>
              <p className="opacity-80">Preenchendo informações da nota fiscal...</p>
            </div>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-2xl flex items-start gap-2.5 text-red-300 text-xs">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Atenção</p>
              <p className="opacity-90">{error}</p>
            </div>
          </div>
        )}

        {/* Hidden Canvas for Frame Processing */}
        <canvas ref={canvasRef} className="hidden" />

        {/* Tab 1: Camera View */}
        {activeTab === 'camera' && (
          <div className="space-y-3">
            {/* Expanded Camera Preview Box (tall height on mobile for easy view) */}
            <div className="relative rounded-2xl overflow-hidden bg-black h-[380px] sm:h-[460px] border border-gray-200 dark:border-white/20 flex items-center justify-center shadow-inner">
              {capturedPreview ? (
                <img src={capturedPreview} alt="Preview" className="w-full h-full object-contain" />
              ) : (
                <>
                  <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                  
                  {/* High contrast viewfinder overlay */}
                  <div className="absolute inset-5 sm:inset-8 border-2 border-dashed border-emerald-400/90 rounded-2xl pointer-events-none flex flex-col items-center justify-center gap-2 bg-gray-100 dark:bg-black/20">
                    <QrCode className="w-10 h-10 text-emerald-400 animate-pulse" />
                    <span className="text-xs bg-black/80 px-3 py-1.5 rounded-full text-emerald-300 font-semibold backdrop-blur-md border border-emerald-500/40 text-center shadow-lg max-w-[90%]">
                      Enquadre o QR CODE aqui bem de perto
                    </span>
                  </div>
                </>
              )}

              {isProcessing && (
                <div className="absolute inset-0 bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <Loader2 className="w-10 h-10 text-emerald-400 animate-spin" />
                  <p className="text-sm font-semibold text-gray-800 dark:text-white">{processingStep}</p>
                  <p className="text-xs text-gray-500 dark:text-white/60">Buscando dados na Receita Federal...</p>
                </div>
              )}
            </div>

            {!capturedPreview ? (
              <button
                onClick={capturePhoto}
                disabled={isProcessing || !cameraActive}
                className="w-full bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/30 text-gray-800 dark:text-white font-semibold py-3.5 px-4 rounded-xl transition flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 text-sm"
              >
                <Camera className="w-5 h-5" />
                Fotografar & Processar Nota Fiscal
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    setCapturedPreview(null);
                    startCamera();
                  }}
                  disabled={isProcessing}
                  className="flex-1 bg-gray-100 dark:bg-white/10 hover:bg-white/20 border border-gray-200 dark:border-white/20 text-gray-800 dark:text-white font-semibold py-2.5 px-4 rounded-xl transition flex items-center justify-center gap-2 text-xs"
                >
                  <RefreshCw className="w-4 h-4" />
                  Tirar Outra Foto
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Upload File */}
        {activeTab === 'upload' && (
          <div className="space-y-4">
            <div className="border-2 border-dashed border-emerald-500/40 hover:border-emerald-400 bg-gray-100 dark:bg-black/30 rounded-2xl p-8 text-center transition group relative cursor-pointer">
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                disabled={isProcessing}
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
              />
              <div className="flex flex-col items-center gap-3">
                <div className="p-4 bg-emerald-500/10 rounded-full text-emerald-400 group-hover:scale-110 transition">
                  <ImageIcon className="w-8 h-8" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-800 dark:text-white">Clique para selecionar foto ou comprovante</p>
                  <p className="text-xs text-gray-500 dark:text-white/50 mt-1">Suporta imagens (JPG, PNG, WEBP) de cupons, notas ou fotos do papel</p>
                </div>
              </div>
            </div>

            {capturedPreview && (
              <div className="relative rounded-2xl overflow-hidden bg-black h-48 border border-gray-200 dark:border-white/10 flex items-center justify-center">
                <img src={capturedPreview} alt="Comprovante" className="h-full object-contain" />
                {isProcessing && (
                  <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <Loader2 className="w-10 h-10 text-emerald-400 animate-spin" />
                    <p className="text-sm font-semibold text-gray-800 dark:text-white">{processingStep}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: QR Code Text / URL */}
        {activeTab === 'qr' && (
          <form onSubmit={handleQrSubmit} className="space-y-4">
            <div>
              <label className="text-xs text-gray-600 dark:text-white/70 font-medium mb-1.5 block">
                Link do QR Code da NFC-e ou Código da Nota Fiscal
              </label>
              <textarea
                value={qrTextInput}
                onChange={(e) => setQrTextInput(e.target.value)}
                placeholder="Cole aqui a URL da NFC-e (ex: https://www.sefaz.gov.br/nfce/qrcode?p=...) ou o código da chave de acesso"
                rows={4}
                className="w-full bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-white/15 rounded-xl p-3 text-xs text-gray-800 dark:text-white placeholder-white/30 focus:outline-none focus:border-emerald-500 font-mono"
              />
            </div>

            <button
              type="submit"
              disabled={isProcessing || !qrTextInput.trim()}
              className="w-full bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/30 text-gray-800 dark:text-white font-semibold py-3 px-4 rounded-xl transition flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 text-xs"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processando QR Code...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Consultar & Extrair Dados do QR Code
                </>
              )}
            </button>
          </form>
        )}

        {/* Footer info */}
        <div className="text-[11px] text-gray-400 dark:text-white/40 border-t border-gray-200 dark:border-white/10 pt-3 flex items-center justify-between">
          <span>O assistente lê e preenche automaticamente o formulário para você revisar.</span>
          <span className="text-emerald-400 font-semibold">100% Automatizado</span>
        </div>

      </div>
    </div>
  );
}
