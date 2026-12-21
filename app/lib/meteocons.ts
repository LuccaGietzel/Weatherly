export function getMeteoconsIcon(conditionId?: number, iconCode?: string): string {
  const isNight = iconCode?.endsWith("n") ?? false;

  // Group 2xx: Thunderstorm
  if (conditionId !== undefined && conditionId >= 200 && conditionId < 300) {
    return isNight ? "meteocons:thunderstorms-night-fill" : "meteocons:thunderstorms-day-fill";
  }

  // Group 3xx: Drizzle
  if (conditionId !== undefined && conditionId >= 300 && conditionId < 400) {
    return isNight
      ? "meteocons:partly-cloudy-night-drizzle-fill"
      : "meteocons:partly-cloudy-day-drizzle-fill";
  }

  // Group 5xx: Rain
  if (conditionId !== undefined && conditionId >= 500 && conditionId < 600) {
    return "meteocons:rain-fill";
  }

  // Group 6xx: Snow
  if (conditionId !== undefined && conditionId >= 600 && conditionId < 700) {
    return isNight
      ? "meteocons:partly-cloudy-night-snow-fill"
      : "meteocons:partly-cloudy-day-snow-fill";
  }

  // Group 7xx: Atmosphere (mist, smoke, haze, fog, dust)
  if (conditionId !== undefined && conditionId >= 700 && conditionId < 800) {
    if (conditionId === 741) {
      return isNight ? "meteocons:fog-night-fill" : "meteocons:fog-day-fill";
    }
    if (conditionId === 711) {
      return "meteocons:smoke-fill";
    }
    if (conditionId === 721) {
      return isNight ? "meteocons:haze-night-fill" : "meteocons:haze-day-fill";
    }
    return "meteocons:mist-fill";
  }

  // Group 800: Clear sky
  if (conditionId === 800) {
    return isNight ? "meteocons:clear-night-fill" : "meteocons:clear-day-fill";
  }

  // Group 801: Few clouds
  if (conditionId === 801) {
    return isNight ? "meteocons:partly-cloudy-night-fill" : "meteocons:partly-cloudy-day-fill";
  }

  // Group 802–804: Scattered / broken / overcast clouds
  if (conditionId !== undefined && conditionId > 801 && conditionId <= 804) {
    return conditionId === 804 ? "meteocons:overcast-fill" : "meteocons:cloudy-fill";
  }

  // Fallback by OpenWeatherMap icon prefix when conditionId is unavailable
  const prefix = iconCode?.slice(0, 2);
  switch (prefix) {
    case "01":
      return isNight ? "meteocons:clear-night-fill" : "meteocons:clear-day-fill";
    case "02":
      return isNight ? "meteocons:partly-cloudy-night-fill" : "meteocons:partly-cloudy-day-fill";
    case "03":
    case "04":
      return "meteocons:cloudy-fill";
    case "09":
    case "10":
      return "meteocons:rain-fill";
    case "11":
      return isNight ? "meteocons:thunderstorms-night-fill" : "meteocons:thunderstorms-day-fill";
    case "13":
      return "meteocons:snow-fill";
    case "50":
      return "meteocons:mist-fill";
    default:
      return isNight ? "meteocons:partly-cloudy-night-fill" : "meteocons:partly-cloudy-day-fill";
  }
}
