import React, { useState, useEffect } from 'react';
import { Sun, Cloud, CloudRain, CloudSnow, CloudLightning, Wind, Droplets, AlertCircle, Thermometer, MapPin, Loader2, Navigation } from 'lucide-react';

export default function Weather() {
  const [locationName, setLocationName] = useState<string>('Obtendo localização...');
  const [weatherData, setWeatherData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchWeather = (latitude: number, longitude: number) => {
    setLoading(true);
    
    // Reverse geocoding
    fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=pt`)
      .then(res => res.json())
      .then(geoData => {
        const city = geoData.city || geoData.locality || 'Localização Atual';
        const state = geoData.principalSubdivision || '';
        setLocationName(`${city}${state ? ` - ${state}` : ''}`);
      })
      .catch(() => setLocationName('Localização Atual'));

    // Weather data
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,surface_pressure,weather_code&hourly=soil_temperature_0cm&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto`)
      .then(res => res.json())
      .then(data => {
        setWeatherData(data);
        setError(null);
      })
      .catch(() => {
        setError('Erro ao carregar dados do clima.');
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    if (!navigator.geolocation) {
      setError('Geolocalização não é suportada por este navegador.');
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        fetchWeather(latitude, longitude);
      },
      (err) => {
        setError('Permissão de localização negada ou indisponível. Por favor, permita o acesso à localização para ver o clima real da sua região.');
        setLoading(false);
      }
    );
  }, []);

  const decodeWMO = (code: number) => {
    if (code === 0) return 'Sunny';
    if (code >= 1 && code <= 3) return 'Cloudy';
    if (code >= 45 && code <= 48) return 'Cloudy'; // Fog
    if (code >= 51 && code <= 67) return 'Rainy';
    if (code >= 71 && code <= 77) return 'Snowy';
    if (code >= 80 && code <= 82) return 'Rainy';
    if (code >= 95 && code <= 99) return 'Stormy';
    return 'Sunny';
  };

  const getConditionLabel = (cond: string) => {
    switch (cond) {
      case 'Sunny': return 'Ensolarado';
      case 'Cloudy': return 'Nublado';
      case 'Rainy': return 'Chuva';
      case 'Snowy': return 'Neve';
      case 'Stormy': return 'Tempestade';
      default: return 'Ensolarado';
    }
  };

  const getWeatherIcon = (cond: string, className = "w-10 h-10") => {
    switch (cond) {
      case 'Sunny': return <Sun className={`${className} text-[#FF8C2E]`} />;
      case 'Cloudy': return <Cloud className={`${className} text-gray-400 dark:text-gray-500`} />;
      case 'Rainy': return <CloudRain className={`${className} text-sky-400`} />;
      case 'Snowy': return <CloudSnow className={`${className} text-sky-200`} />;
      case 'Stormy': return <CloudLightning className={`${className} text-indigo-500`} />;
      default: return <Sun className={`${className} text-[#FF8C2E]`} />;
    }
  };

  const getAdvisories = (current: any, daily: any) => {
    const advices = [];
    const temp = current.temperature_2m;
    const wind = current.wind_speed_10m;
    const humidity = current.relative_humidity_2m;
    const rainProb = daily.precipitation_probability_max[0];

    if (rainProb > 70) {
      advices.push('Alta probabilidade de chuva hoje. Evite pulverização química.');
    } else if (wind > 20) {
      advices.push('Ventos fortes. Condições desfavoráveis para aplicação de defensivos.');
    } else {
      advices.push('Condições climáticas favoráveis para manejo no campo.');
    }

    if (humidity > 85) {
      advices.push('Alta umidade. Fique atento ao risco de doenças fúngicas nas lavouras.');
    } else if (humidity < 40) {
      advices.push('Baixa umidade do ar. Avalie a necessidade de irrigação.');
    }

    if (temp > 32) {
      advices.push('Temperaturas muito altas. Risco de estresse hídrico nas plantas.');
    } else if (temp < 10) {
      advices.push('Temperaturas baixas. Atenção ao risco de geada nas próximas madrugadas.');
    }
    
    if (advices.length < 3) {
        advices.push('Mantenha o monitoramento constante das condições de solo e clima local.');
    }

    return advices.slice(0, 3);
  };

  const getDayName = (dateStr: string) => {
    const date = new Date(dateStr + 'T00:00:00');
    return date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-gray-500 dark:text-[#FEF3DF]/60">
        <Loader2 className="w-10 h-10 animate-spin mb-4 text-[#00843D]" />
        <p className="font-semibold">Obtendo dados climáticos da sua localização...</p>
        <p className="text-xs mt-2">Por favor, permita o acesso à localização no seu navegador.</p>
      </div>
    );
  }

  if (error && !weatherData) {
    return (
      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-6 rounded-3xl flex flex-col items-center text-center max-w-md mx-auto my-10">
        <MapPin className="w-12 h-12 text-red-500 mb-4" />
        <h3 className="text-lg font-semibold text-red-700 dark:text-red-400 mb-2">Não foi possível carregar o clima</h3>
        <p className="text-sm text-red-600 dark:text-red-300 mb-6">{error}</p>
        <button 
          onClick={() => {
            setError(null);
            setLoading(true);
            navigator.geolocation.getCurrentPosition(
              (pos) => fetchWeather(pos.coords.latitude, pos.coords.longitude),
              (err) => { setError('Permissão de localização negada ou indisponível.'); setLoading(false); }
            );
          }}
          className="bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 px-6 py-2 rounded-xl font-semibold text-sm hover:bg-red-200 dark:hover:bg-red-900/60 transition-colors"
        >
          Tentar Novamente
        </button>
      </div>
    );
  }

  if (!weatherData) return null;

  const current = weatherData.current;
  const daily = weatherData.daily;
  const conditionStr = decodeWMO(current.weather_code);
  const advisories = getAdvisories(current, daily);
  const currentHour = new Date().getHours();
  // Safe access to soil temp
  const soilTemp = weatherData.hourly?.soil_temperature_0cm?.[currentHour] ?? current.temperature_2m;

  return (
    <div className="space-y-6 text-gray-800 dark:text-[#FEF3DF]">
      {/* City Switcher / Location Header */}
      <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 p-4 rounded-3xl shadow-sm flex flex-col sm:flex-row justify-between items-center gap-4">
        <div className="flex items-center gap-2">
          <Navigation className="text-[#00843D] dark:text-[#C7E995] w-5 h-5" />
          <span className="font-semibold text-sm">Sua Localização Atual: <span className="text-[#00843D] dark:text-[#C7E995]">{locationName}</span></span>
        </div>
        <button 
          onClick={() => {
            setLoading(true);
            navigator.geolocation.getCurrentPosition(
              (pos) => fetchWeather(pos.coords.latitude, pos.coords.longitude),
              (err) => { setError('Permissão de localização negada.'); setLoading(false); }
            );
          }}
          className="bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-[#FEF3DF]/70 hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 dark:bg-white/10 px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2"
        >
          <MapPin className="w-3.5 h-3.5" />
          Atualizar Localização
        </button>
      </div>

      {/* Main forecast card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Core Climate block */}
        <div className="md:col-span-2 bg-gradient-to-br from-white to-gray-50 dark:from-[#183028] dark:to-[#183028]/90 border border-gray-100 dark:border-[#00843D]/30 p-6 rounded-3xl shadow-lg relative overflow-hidden flex flex-col justify-between min-h-[250px]">
          <div>
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-2xl font-bold">{locationName.split(' - ')[0]}</h3>
                {locationName.includes('-') && (
                  <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-semibold uppercase tracking-wider">{locationName.split(' - ')[1]}</p>
                )}
              </div>
              <div className="flex items-center gap-2 bg-white/65 dark:bg-[#00843D]/20 px-3 py-1.5 rounded-2xl border border-[#00843D]/10">
                {getWeatherIcon(conditionStr, "w-6 h-6")}
                <span className="text-xs font-semibold">{getConditionLabel(conditionStr)}</span>
              </div>
            </div>

            <div className="flex items-baseline gap-2 mt-6">
              <span className="text-6xl font-bold tracking-tighter">{Math.round(current.temperature_2m)}°C</span>
              <span className="text-xs font-medium text-gray-500 dark:text-[#FEF3DF]/60">Sensação térmica de {Math.round(current.apparent_temperature)}°C</span>
            </div>
          </div>

          {/* Quick stats bottom */}
          <div className="grid grid-cols-3 gap-2 mt-6 border-t border-gray-100 dark:border-[#00843D]/10 pt-4">
            <div className="flex items-center gap-2">
              <Wind className="w-5 h-5 text-[#00843D] dark:text-[#C7E995]" />
              <div>
                <p className="text-[10px] text-gray-500 dark:text-[#FEF3DF]/60 uppercase font-bold">Ventos</p>
                <p className="text-sm font-semibold">{Math.round(current.wind_speed_10m)} km/h</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Droplets className="w-5 h-5 text-sky-500" />
              <div>
                <p className="text-[10px] text-gray-500 dark:text-[#FEF3DF]/60 uppercase font-bold">Umidade</p>
                <p className="text-sm font-semibold">{Math.round(current.relative_humidity_2m)}%</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Thermometer className="w-5 h-5 text-[#FF8C2E]" />
              <div>
                <p className="text-[10px] text-gray-500 dark:text-[#FEF3DF]/60 uppercase font-bold">Temp. Solo</p>
                <p className="text-sm font-semibold">{Math.round(soilTemp)}°C</p>
              </div>
            </div>
          </div>
        </div>

        {/* Agricultural Advisories Box */}
        <div className="bg-gradient-to-br from-[#FEF3DF] to-[#fcfcfc] dark:from-[#183028] dark:to-[#183028]/70 border border-[#FF8C2E]/20 p-6 rounded-3xl shadow-md flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <AlertCircle className="text-[#FF8C2E] w-5 h-5" />
              <h4 className="font-semibold text-[#183028] dark:text-[#FEF3DF] text-sm uppercase tracking-wider">Recomendações Agrícolas</h4>
            </div>
            <ul className="space-y-3">
              {advisories.map((adv, index) => (
                <li key={index} className="text-xs text-gray-700 dark:text-[#FEF3DF]/90 font-medium leading-relaxed bg-white/40 dark:bg-black/20 p-2.5 rounded-xl border border-gray-100 dark:border-[#00843D]/10">
                  {adv}
                </li>
              ))}
            </ul>
          </div>
          <div className="text-[10px] text-gray-400 dark:text-[#FEF3DF]/40 mt-4 text-right italic">
            Atualizado com base no clima atual
          </div>
        </div>
      </div>

      {/* Weekly predictions */}
      <div>
        <h4 className="text-lg font-semibold mb-4">Previsão para os Próximos Dias</h4>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {daily.time.slice(1, 6).map((timeStr: string, index: number) => {
            // Using array index + 1 to offset from current day
            const offset = index + 1;
            const tempMax = daily.temperature_2m_max[offset];
            const tempMin = daily.temperature_2m_min[offset];
            const rainProb = daily.precipitation_probability_max[offset];
            const code = daily.weather_code[offset];
            const condStr = decodeWMO(code);
            
            return (
              <div 
                key={timeStr}
                className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 p-4 rounded-2xl text-center shadow-sm flex flex-col items-center justify-between gap-3"
              >
                <p className="font-semibold text-sm text-gray-700 dark:text-[#FEF3DF] capitalize">{getDayName(timeStr)}</p>
                {getWeatherIcon(condStr, "w-8 h-8")}
                <div>
                  <p className="text-xs font-bold">{Math.round(tempMax)}° / {Math.round(tempMin)}°</p>
                  <span className="text-[10px] text-sky-500 font-semibold flex items-center justify-center gap-0.5 mt-1">
                    <Droplets className="w-2.5 h-2.5" /> {rainProb}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
