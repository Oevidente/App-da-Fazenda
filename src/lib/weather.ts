import { doc, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export const WEATHER_LOCATION_STORAGE_KEY = 'agro_weather_location';
export const WEATHER_LOCATION_EVENT = 'agro_weather_location_changed';

export interface WeatherLocation {
  name: string;
  lat: number;
  lon: number;
}

export interface CitySearchResult {
  id: number;
  name: string;
  state: string;
  country: string;
  displayName: string;
  lat: number;
  lon: number;
}

export interface OpenMeteoResponse {
  current: {
    temperature_2m: number;
    relative_humidity_2m: number;
    apparent_temperature: number;
    wind_speed_10m: number;
    surface_pressure: number;
    weather_code: number;
  };
  hourly?: {
    soil_temperature_0cm?: number[];
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: number[];
  };
}

export type WeatherConditionKey = 'Sunny' | 'Cloudy' | 'Rainy' | 'Snowy' | 'Stormy';

export function decodeWMO(code: number): WeatherConditionKey {
  if (code === 0) return 'Sunny';
  if (code >= 1 && code <= 3) return 'Cloudy';
  if (code >= 45 && code <= 48) return 'Cloudy';
  if (code >= 51 && code <= 67) return 'Rainy';
  if (code >= 71 && code <= 77) return 'Snowy';
  if (code >= 80 && code <= 82) return 'Rainy';
  if (code >= 95 && code <= 99) return 'Stormy';
  return 'Sunny';
}

export function getConditionLabel(cond: WeatherConditionKey): string {
  switch (cond) {
    case 'Sunny':
      return 'Ensolarado';
    case 'Cloudy':
      return 'Nublado';
    case 'Rainy':
      return 'Chuva';
    case 'Snowy':
      return 'Neve';
    case 'Stormy':
      return 'Tempestade';
    default:
      return 'Ensolarado';
  }
}

export function isValidWeatherLocation(value: unknown): value is WeatherLocation {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.name === 'string' &&
    candidate.name.trim().length > 0 &&
    typeof candidate.lat === 'number' &&
    Number.isFinite(candidate.lat) &&
    typeof candidate.lon === 'number' &&
    Number.isFinite(candidate.lon)
  );
}

export function getCachedWeatherLocation(): WeatherLocation | null {
  try {
    const raw = localStorage.getItem(WEATHER_LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isValidWeatherLocation(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function setCachedWeatherLocation(loc: WeatherLocation | null): void {
  try {
    if (loc && isValidWeatherLocation(loc)) {
      localStorage.setItem(WEATHER_LOCATION_STORAGE_KEY, JSON.stringify(loc));
    } else {
      localStorage.removeItem(WEATHER_LOCATION_STORAGE_KEY);
    }
    window.dispatchEvent(new Event(WEATHER_LOCATION_EVENT));
  } catch {
    // Ignore storage write errors
  }
}

export async function saveWeatherLocation(loc: WeatherLocation): Promise<void> {
  const normalized: WeatherLocation = {
    name: loc.name.trim(),
    lat: Number(loc.lat),
    lon: Number(loc.lon),
  };
  setCachedWeatherLocation(normalized);
  await setDoc(
    doc(db, 'settings', 'farm'),
    {
      weatherLocation: normalized,
      updatedAt: Date.now(),
    },
    { merge: true }
  );
}

export async function searchCity(name: string): Promise<CitySearchResult[]> {
  const trimmed = name.trim();
  if (trimmed.length < 2) return [];

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed
  )}&count=5&language=pt`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Falha ao buscar cidades');
  }
  const data = await res.json();
  const results = Array.isArray(data?.results) ? data.results : [];

  return results.map((item: any) => {
    const cityName = String(item.name || '').trim();
    const state = String(item.admin1 || '').trim();
    const country = String(item.country || '').trim();
    const parts = [cityName, state].filter(Boolean);
    const displayName = parts.length > 0 ? parts.join(' - ') : cityName;
    return {
      id: Number(item.id || `${item.latitude}${item.longitude}`),
      name: cityName,
      state,
      country,
      displayName,
      lat: Number(item.latitude),
      lon: Number(item.longitude),
    } as CitySearchResult;
  });
}

export async function fetchWeather(lat: number, lon: number): Promise<OpenMeteoResponse> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,surface_pressure,weather_code&hourly=soil_temperature_0cm&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Erro ao carregar dados do clima.');
  }
  const data = await res.json();
  if (!data || !data.current) {
    throw new Error('Resposta climática inválida.');
  }
  return data as OpenMeteoResponse;
}

export async function reverseGeocodeCity(lat: number, lon: number): Promise<string> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=pt`
    );
    if (!res.ok) return 'Localização Atual';
    const geoData = await res.json();
    const city = geoData.city || geoData.locality || 'Localização Atual';
    const state = geoData.principalSubdivision || '';
    return `${city}${state ? ` - ${state}` : ''}`;
  } catch {
    return 'Localização Atual';
  }
}
