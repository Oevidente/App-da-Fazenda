import React, { useState, useEffect, useRef } from 'react';
import {
  Sun,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudLightning,
  Wind,
  Droplets,
  AlertCircle,
  Thermometer,
  MapPin,
  Loader2,
  Navigation,
  Search,
  X,
} from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CitySearchResult,
  OpenMeteoResponse,
  WeatherConditionKey,
  WeatherLocation,
  decodeWMO,
  fetchWeather,
  getCachedWeatherLocation,
  getConditionLabel,
  isValidWeatherLocation,
  reverseGeocodeCity,
  saveWeatherLocation,
  searchCity,
  setCachedWeatherLocation,
} from '../lib/weather';

type LocationSource = 'farm' | 'gps';

export default function Weather() {
  const [locationName, setLocationName] = useState<string>('');
  const [locationSource, setLocationSource] = useState<LocationSource>('farm');
  const [weatherData, setWeatherData] = useState<OpenMeteoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // City search state
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<CitySearchResult[]>([]);
  const [searchingCities, setSearchingCities] = useState(false);
  const [citySearchError, setCitySearchError] = useState<string | null>(null);
  const [hasSearchedCity, setHasSearchedCity] = useState(false);

  const requestSeqRef = useRef(0);
  const loadedCoordsRef = useRef<{ lat: number; lon: number; source: LocationSource } | null>(null);

  const loadWeatherForCoords = async (
    lat: number,
    lon: number,
    name: string,
    source: LocationSource
  ) => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setFetchError(null);
    setLocationName(name);
    setLocationSource(source);

    try {
      const data = await fetchWeather(lat, lon);
      if (requestSeqRef.current !== seq) return;
      loadedCoordsRef.current = { lat, lon, source };
      setWeatherData(data);
      setGpsNotice(null);
    } catch {
      if (requestSeqRef.current !== seq) return;
      setFetchError('Não foi possível carregar a previsão do tempo. Tente buscar a cidade novamente.');
    } finally {
      if (requestSeqRef.current === seq) {
        setLoading(false);
      }
    }
  };

  const requestGpsLocation = () => {
    const seq = ++requestSeqRef.current;
    setGpsNotice(null);
    setFetchError(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsNotice('Geolocalização não disponível neste navegador. Busque sua cidade abaixo.');
      setLoading(false);
      return;
    }

    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        if (requestSeqRef.current !== seq) return;
        const { latitude, longitude } = position.coords;
        const resolvedName = await reverseGeocodeCity(latitude, longitude);
        if (requestSeqRef.current !== seq) return;
        await loadWeatherForCoords(latitude, longitude, resolvedName, 'gps');
      },
      () => {
        if (requestSeqRef.current !== seq) return;
        setGpsNotice(
          'Localização automática indisponível ou negada. Busque e selecione a cidade da propriedade abaixo.'
        );
        setLoading(false);
      },
      { timeout: 8000 }
    );
  };

  useEffect(() => {
    const cached = getCachedWeatherLocation();
    let initialResolved = false;

    if (cached) {
      initialResolved = true;
      loadWeatherForCoords(cached.lat, cached.lon, cached.name, 'farm');
    }

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'farm'),
      (snap) => {
        const data = snap.exists() ? snap.data() : null;
        const remoteLoc = data?.weatherLocation;

        if (isValidWeatherLocation(remoteLoc)) {
          const prevCached = getCachedWeatherLocation();
          if (
            !prevCached ||
            prevCached.lat !== remoteLoc.lat ||
            prevCached.lon !== remoteLoc.lon ||
            prevCached.name !== remoteLoc.name
          ) {
            setCachedWeatherLocation(remoteLoc);
          }

          const current = loadedCoordsRef.current;
          if (
            !initialResolved ||
            !current ||
            current.source !== 'farm' ||
            current.lat !== remoteLoc.lat ||
            current.lon !== remoteLoc.lon
          ) {
            initialResolved = true;
            loadWeatherForCoords(remoteLoc.lat, remoteLoc.lon, remoteLoc.name, 'farm');
          }
          return;
        }

        if (!initialResolved) {
          initialResolved = true;
          requestGpsLocation();
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/farm');
        if (!initialResolved) {
          initialResolved = true;
          requestGpsLocation();
        }
      }
    );

    return () => {
      unsubSettings();
      requestSeqRef.current += 1;
    };
  }, []);

  // Debounced city search
  useEffect(() => {
    const trimmed = cityQuery.trim();
    if (trimmed.length < 2) {
      setCityResults([]);
      setCitySearchError(null);
      setHasSearchedCity(false);
      setSearchingCities(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingCities(true);
      setCitySearchError(null);
      try {
        const results = await searchCity(trimmed);
        if (!cancelled) {
          setCityResults(results);
          setHasSearchedCity(true);
        }
      } catch {
        if (!cancelled) {
          setCitySearchError('Erro ao buscar cidades. Verifique sua conexão.');
          setCityResults([]);
          setHasSearchedCity(true);
        }
      } finally {
        if (!cancelled) {
          setSearchingCities(false);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cityQuery]);

  const handleManualCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cityQuery.trim();
    if (trimmed.length < 2) return;
    setSearchingCities(true);
    setCitySearchError(null);
    try {
      const results = await searchCity(trimmed);
      setCityResults(results);
      setHasSearchedCity(true);
    } catch {
      setCitySearchError('Erro ao buscar cidades. Verifique sua conexão.');
      setCityResults([]);
      setHasSearchedCity(true);
    } finally {
      setSearchingCities(false);
    }
  };

  const handleSelectCity = async (city: CitySearchResult) => {
    const loc: WeatherLocation = {
      name: city.displayName,
      lat: city.lat,
      lon: city.lon,
    };
    setCityQuery('');
    setCityResults([]);
    setHasSearchedCity(false);
    setGpsNotice(null);
    await loadWeatherForCoords(loc.lat, loc.lon, loc.name, 'farm');
    try {
      await saveWeatherLocation(loc);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'settings/farm');
    }
  };

  const getWeatherIcon = (cond: WeatherConditionKey, className = 'w-10 h-10') => {
    switch (cond) {
      case 'Sunny':
        return <Sun className={`${className} text-[#FF8C2E]`} />;
      case 'Cloudy':
        return <Cloud className={`${className} text-gray-400 dark:text-gray-500`} />;
      case 'Rainy':
        return <CloudRain className={`${className} text-sky-400`} />;
      case 'Snowy':
        return <CloudSnow className={`${className} text-sky-200`} />;
      case 'Stormy':
        return <CloudLightning className={`${className} text-indigo-500`} />;
      default:
        return <Sun className={`${className} text-[#FF8C2E]`} />;
    }
  };

  const getAdvisories = (current: OpenMeteoResponse['current'], daily: OpenMeteoResponse['daily']) => {
    const advices: string[] = [];
    const temp = current.temperature_2m;
    const wind = current.wind_speed_10m;
    const humidity = current.relative_humidity_2m;
    const rainProb = daily.precipitation_probability_max[0] ?? 0;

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

  const citySearchBar = (
    <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 p-4 rounded-3xl shadow-sm space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Navigation className="text-[#00843D] dark:text-[#C7E995] w-5 h-5 shrink-0" />
          {weatherData && locationName ? (
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-semibold text-sm text-gray-800 dark:text-[#FEF3DF] truncate">
                {locationName}
              </span>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                  locationSource === 'farm'
                    ? 'bg-[#00843D]/10 text-[#00843D] dark:text-[#C7E995] border-[#00843D]/25'
                    : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                }`}
              >
                {locationSource === 'farm' ? 'Local da fazenda' : 'Sua localização'}
              </span>
            </div>
          ) : (
            <span className="font-semibold text-sm text-gray-800 dark:text-[#FEF3DF]">
              Defina a cidade da propriedade ou use sua localização
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
          <form onSubmit={handleManualCitySearch} className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-[#FEF3DF]/45 pointer-events-none" />
            <input
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Buscar cidade..."
              aria-label="Buscar cidade"
              className="w-full pl-10 pr-9 py-2 bg-gray-50 dark:bg-[#183028]/60 border border-gray-200 dark:border-[#00843D]/30 rounded-xl text-sm text-gray-800 dark:text-[#FEF3DF] placeholder-gray-400 dark:placeholder-[#FEF3DF]/40 focus:outline-none focus:ring-2 focus:ring-[#00843D]"
            />
            {cityQuery && (
              <button
                type="button"
                onClick={() => {
                  setCityQuery('');
                  setCityResults([]);
                  setHasSearchedCity(false);
                }}
                aria-label="Limpar busca de cidade"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:text-[#FEF3DF]/50 dark:hover:text-[#FEF3DF]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </form>

          <button
            type="button"
            onClick={requestGpsLocation}
            className="bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-[#FEF3DF] hover:bg-[#00843D]/15 dark:hover:bg-[#00843D]/25 px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap border border-gray-200 dark:border-[#00843D]/30"
          >
            <MapPin className="w-3.5 h-3.5 text-[#00843D] dark:text-[#C7E995]" />
            Usar minha localização
          </button>
        </div>
      </div>

      {gpsNotice && (
        <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl px-3.5 py-2.5 text-xs font-medium text-amber-700 dark:text-amber-300 flex items-center gap-2">
          <MapPin className="w-4 h-4 shrink-0" />
          <span>{gpsNotice}</span>
        </div>
      )}

      {fetchError && (
        <div className="bg-red-500/10 border border-red-500/25 rounded-2xl px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{fetchError}</span>
        </div>
      )}

      {searchingCities && (
        <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-[#FEF3DF]/60 px-1">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00843D]" />
          <span>Buscando cidades...</span>
        </div>
      )}

      {citySearchError && (
        <p className="text-xs text-red-600 dark:text-red-400 px-1">{citySearchError}</p>
      )}

      {!searchingCities && cityResults.length > 0 && (
        <div className="border border-gray-200 dark:border-[#00843D]/30 rounded-2xl overflow-hidden divide-y divide-gray-100 dark:divide-[#00843D]/15 bg-gray-50 dark:bg-black/20">
          {cityResults.map((city) => (
            <button
              key={city.id}
              type="button"
              onClick={() => handleSelectCity(city)}
              className="w-full px-4 py-2.5 text-left hover:bg-[#00843D]/10 dark:hover:bg-[#00843D]/20 transition-colors flex items-center justify-between gap-2 text-sm"
            >
              <span className="font-semibold text-gray-800 dark:text-[#FEF3DF] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#00843D] dark:text-[#C7E995] shrink-0" />
                {city.displayName}
              </span>
              {city.country && (
                <span className="text-xs text-gray-500 dark:text-[#FEF3DF]/55 shrink-0">
                  {city.country}
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {!searchingCities && hasSearchedCity && cityResults.length === 0 && !citySearchError && (
        <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 px-1">
          Nenhuma cidade encontrada para “{cityQuery}”. Tente outro nome.
        </p>
      )}
    </div>
  );

  if (loading && !weatherData) {
    return (
      <div className="space-y-6 text-gray-800 dark:text-[#FEF3DF]">
        {citySearchBar}
        <div className="flex flex-col items-center justify-center py-16 text-gray-500 dark:text-[#FEF3DF]/60">
          <Loader2 className="w-10 h-10 animate-spin mb-4 text-[#00843D]" />
          <p className="font-semibold">Obtendo dados climáticos...</p>
        </div>
      </div>
    );
  }

  if (!weatherData) {
    return (
      <div className="space-y-6 text-gray-800 dark:text-[#FEF3DF]">
        {citySearchBar}
        <div className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 p-8 rounded-3xl text-center max-w-lg mx-auto shadow-sm">
          <MapPin className="w-10 h-10 text-[#00843D] dark:text-[#C7E995] mx-auto mb-3" />
          <h3 className="text-lg font-semibold mb-1">Escolha uma cidade para ver o clima</h3>
          <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/65">
            Digite o nome da cidade acima e clique no resultado correspondente para salvar como local da fazenda.
          </p>
        </div>
      </div>
    );
  }

  const current = weatherData.current;
  const daily = weatherData.daily;
  const conditionStr = decodeWMO(current.weather_code);
  const advisories = getAdvisories(current, daily);
  const currentHour = new Date().getHours();
  const soilTemp = weatherData.hourly?.soil_temperature_0cm?.[currentHour] ?? current.temperature_2m;

  return (
    <div className="space-y-6 text-gray-800 dark:text-[#FEF3DF]">
      {citySearchBar}

      {/* Main forecast card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 bg-gradient-to-br from-white to-gray-50 dark:from-[#183028] dark:to-[#183028]/90 border border-gray-100 dark:border-[#00843D]/30 p-6 rounded-3xl shadow-lg relative overflow-hidden flex flex-col justify-between min-h-[250px]">
          <div>
            <div className="flex justify-between items-start gap-3">
              <div>
                <h3 className="text-2xl font-bold">{locationName.split(' - ')[0]}</h3>
                {locationName.includes(' - ') && (
                  <p className="text-xs text-gray-500 dark:text-[#FEF3DF]/60 font-semibold uppercase tracking-wider">
                    {locationName.split(' - ').slice(1).join(' - ')}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 bg-white/65 dark:bg-[#00843D]/20 px-3 py-1.5 rounded-2xl border border-[#00843D]/10 shrink-0">
                {getWeatherIcon(conditionStr, 'w-6 h-6')}
                <span className="text-xs font-semibold">{getConditionLabel(conditionStr)}</span>
              </div>
            </div>

            <div className="flex items-baseline gap-2 mt-6">
              <span className="text-6xl font-bold tracking-tighter">
                {Math.round(current.temperature_2m)}°C
              </span>
              <span className="text-xs font-medium text-gray-500 dark:text-[#FEF3DF]/60">
                Sensação térmica de {Math.round(current.apparent_temperature)}°C
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-6 border-t border-gray-100 dark:border-[#00843D]/10 pt-4">
            <div className="flex items-center gap-2">
              <Wind className="w-5 h-5 text-[#00843D] dark:text-[#C7E995]" />
              <div>
                <p className="text-[10px] text-gray-500 dark:text-[#FEF3DF]/60 uppercase font-bold">
                  Ventos
                </p>
                <p className="text-sm font-semibold">{Math.round(current.wind_speed_10m)} km/h</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Droplets className="w-5 h-5 text-sky-500" />
              <div>
                <p className="text-[10px] text-gray-500 dark:text-[#FEF3DF]/60 uppercase font-bold">
                  Umidade
                </p>
                <p className="text-sm font-semibold">{Math.round(current.relative_humidity_2m)}%</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Thermometer className="w-5 h-5 text-[#FF8C2E]" />
              <div>
                <p className="text-[10px] text-gray-500 dark:text-[#FEF3DF]/60 uppercase font-bold">
                  Temp. Solo
                </p>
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
              <h4 className="font-semibold text-[#183028] dark:text-[#FEF3DF] text-sm uppercase tracking-wider">
                Recomendações Agrícolas
              </h4>
            </div>
            <ul className="space-y-3">
              {advisories.map((adv, index) => (
                <li
                  key={index}
                  className="text-xs text-gray-700 dark:text-[#FEF3DF]/90 font-medium leading-relaxed bg-white/40 dark:bg-black/20 p-2.5 rounded-xl border border-gray-100 dark:border-[#00843D]/10"
                >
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
            const offset = index + 1;
            const tempMax = daily.temperature_2m_max[offset];
            const tempMin = daily.temperature_2m_min[offset];
            const rainProb = daily.precipitation_probability_max[offset];
            const code = daily.weather_code[offset];
            const dayCondition = decodeWMO(code);

            return (
              <div
                key={timeStr}
                className="bg-white dark:bg-[#183028] border border-gray-100 dark:border-[#00843D]/20 p-4 rounded-2xl text-center shadow-sm flex flex-col items-center justify-between gap-3"
              >
                <p className="font-semibold text-sm text-gray-700 dark:text-[#FEF3DF] capitalize">
                  {getDayName(timeStr)}
                </p>
                {getWeatherIcon(dayCondition, 'w-8 h-8')}
                <div>
                  <p className="text-xs font-bold">
                    {Math.round(tempMax)}° / {Math.round(tempMin)}°
                  </p>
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
