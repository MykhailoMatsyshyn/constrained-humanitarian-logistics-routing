"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

interface Weather {
  temp: number;
  code: number;
  wind: number;
}

function weatherIcon(code: number): string {
  if (code === 0 || code === 1) return "☀️";
  if (code === 2 || code === 3) return "⛅";
  if (code >= 45 && code <= 48) return "🌫️";
  if (code >= 51 && code <= 67) return "🌧️";
  if (code >= 71 && code <= 77) return "❄️";
  if (code >= 80 && code <= 82) return "🌦️";
  if (code >= 95 && code <= 99) return "⛈️";
  return "🌤️";
}

export function WeatherWidget() {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [weather, setWeather] = useState<Weather | null>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    fetch(
      "https://api.open-meteo.com/v1/forecast?latitude=49.8397&longitude=24.0297&current=temperature_2m,weather_code,wind_speed_10m&timezone=Europe/Kiev",
    )
      .then((r) => r.json())
      .then((d) => {
        if (d.current) {
          setWeather({
            temp: Math.round(d.current.temperature_2m),
            code: d.current.weather_code,
            wind: Math.round(d.current.wind_speed_10m),
          });
        }
      })
      .catch(() => {});
  }, []);

  if (!mounted || !weather) return null;

  const isDark = resolvedTheme === "dark";

  return (
    <div
      className="flex h-[34px] items-center gap-2 rounded-full px-3"
      style={{
        background: isDark
          ? "linear-gradient(180deg, rgba(39,39,42,0.92) 0%, rgba(24,24,27,0.85) 100%)"
          : "linear-gradient(180deg, rgba(255,255,255,0.7) 0%, rgba(255,255,255,0.5) 100%)",
        border: isDark
          ? "1px solid rgba(255,255,255,0.16)"
          : "1px solid rgba(0,0,0,0.09)",
        backdropFilter: "blur(20px) saturate(1.5)",
        WebkitBackdropFilter: "blur(20px) saturate(1.5)",
        boxShadow: isDark
          ? "inset 0 1px 0 rgba(255,255,255,0.08), inset 0 -1px 0 rgba(0,0,0,0.35), 0 4px 14px rgba(0,0,0,0.45)"
          : "inset 0 1px 0 rgba(255,255,255,0.85), 0 4px 14px rgba(0,0,0,0.08)",
      }}
    >
      <span className="flex items-center justify-center text-lg leading-none">
        {weatherIcon(weather.code)}
      </span>
      <span
        className="text-base font-semibold"
        style={{ color: isDark ? "#f4f4f5" : "#3f3f46" }}
      >
        {weather.temp}°C
      </span>
      <span
        className="text-sm font-medium"
        style={{ color: isDark ? "#a1a1aa" : "#71717a" }}
      >
        {weather.wind} m/s
      </span>
    </div>
  );
}
