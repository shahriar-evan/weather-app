const apiKey = "c2e6898916c31731edadb121b020fdf2";

const elements = {
  body: document.body,
  searchForm: document.getElementById("searchForm"),
  cityInput: document.getElementById("city"),
  searchButton: document.getElementById("searchButton"),
  locationButton: document.getElementById("locationButton"),
  loader: document.getElementById("loader"),
  statusMessage: document.getElementById("statusMessage"),
  weatherLabel: document.getElementById("weatherLabel"),
  icon: document.getElementById("icon"),
  cityName: document.getElementById("cityName"),
  temp: document.getElementById("temp"),
  feelsLike: document.getElementById("feelsLike"),
  condition: document.getElementById("condition"),
  humidity: document.getElementById("humidity"),
  wind: document.getElementById("wind"),
  pressure: document.getElementById("pressure"),
  visibility: document.getElementById("visibility"),
  forecast: document.getElementById("forecast"),
  forecastHint: document.getElementById("forecastHint"),
};

const themeByCondition = {
  Clear: "theme-clear",
  Clouds: "theme-clouds",
  Rain: "theme-rain",
  Drizzle: "theme-rain",
  Thunderstorm: "theme-storm",
  Snow: "theme-snow",
  Mist: "theme-mist",
  Smoke: "theme-mist",
  Haze: "theme-mist",
  Dust: "theme-mist",
  Fog: "theme-mist",
  Sand: "theme-mist",
  Ash: "theme-mist",
  Squall: "theme-storm",
  Tornado: "theme-storm",
};

function setLoading(isLoading, message = null) {
  elements.loader.style.display = isLoading ? "block" : "none";
  elements.searchButton.disabled = isLoading;
  elements.locationButton.disabled = isLoading;
  elements.cityInput.disabled = isLoading;

  if (message !== null) {
    setStatus(message, isLoading ? "loading" : "");
  }
}

function setStatus(message, type = "") {
  elements.statusMessage.textContent = message;
  elements.statusMessage.dataset.type = type;
}

function roundTemp(value) {
  return `${Math.round(value)}°C`;
}

function formatWind(speed) {
  return `${Math.round(speed * 3.6)} km/h`;
}

function formatVisibility(meters) {
  if (!Number.isFinite(meters)) {
    return "--";
  }

  return `${(meters / 1000).toFixed(1)} km`;
}

async function fetchWeather(url) {
  const response = await fetch(url);
  const data = await response.json();

  if (!response.ok || Number(data.cod) >= 400) {
    throw new Error(data.message || "Weather data is unavailable right now.");
  }

  return data;
}

async function getWeather() {
  const city = elements.cityInput.value.trim();

  if (!city) {
    setStatus("Please enter a city name.", "error");
    elements.cityInput.focus();
    return;
  }

  setLoading(true, `Checking weather for ${city}...`);

  try {
    const weatherUrl = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&units=metric&appid=${apiKey}`;
    const data = await fetchWeather(weatherUrl);

    updateUI(data);
    await getForecast(data.coord.lat, data.coord.lon);
    localStorage.setItem("lastCity", data.name);
    setStatus(`Updated weather for ${data.name}.`, "success");
  } catch (error) {
    setStatus(getFriendlyError(error), "error");
  } finally {
    setLoading(false);
  }
}

function getLocation() {
  if (!navigator.geolocation) {
    setStatus("Your browser does not support location search.", "error");
    return;
  }

  setLoading(true, "Finding your location...");
  navigator.geolocation.getCurrentPosition(successLocation, errorLocation, {
    enableHighAccuracy: true,
    timeout: 10000,
    maximumAge: 300000,
  });
}

async function successLocation(position) {
  const lat = position.coords.latitude;
  const lon = position.coords.longitude;

  try {
    const weatherUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${apiKey}`;
    const data = await fetchWeather(weatherUrl);

    updateUI(data);
    await getForecast(lat, lon);
    localStorage.setItem("lastCity", data.name);
    setStatus(`Updated weather for ${data.name}.`, "success");
  } catch (error) {
    setStatus(getFriendlyError(error), "error");
  } finally {
    setLoading(false);
  }
}

function errorLocation(error) {
  const messages = {
    1: "Location access was denied. Search by city instead.",
    2: "Your location is unavailable right now.",
    3: "Location request timed out. Try again.",
  };

  setLoading(false);
  setStatus(messages[error.code] || "Could not get your location.", "error");
}

function getFriendlyError(error) {
  const message = error.message.toLowerCase();

  if (message.includes("city not found")) {
    return "City not found. Check the spelling and try again.";
  }

  if (message.includes("invalid api key")) {
    return "Weather service key is invalid. Add a valid OpenWeather API key.";
  }

  if (message.includes("failed to fetch")) {
    return "Network error. Check your connection and try again.";
  }

  return error.message || "Something went wrong. Try again.";
}

function updateUI(data) {
  const weather = data.weather[0];
  const description = weather.description.replace(/\b\w/g, (letter) => letter.toUpperCase());

  elements.weatherLabel.textContent = "Current weather";
  elements.cityName.textContent = `${data.name}, ${data.sys.country}`;
  elements.temp.textContent = roundTemp(data.main.temp);
  elements.feelsLike.textContent = `Feels like ${roundTemp(data.main.feels_like)}`;
  elements.condition.textContent = description;
  elements.humidity.textContent = `${data.main.humidity}%`;
  elements.wind.textContent = formatWind(data.wind.speed);
  elements.pressure.textContent = `${data.main.pressure} hPa`;
  elements.visibility.textContent = formatVisibility(data.visibility);
  elements.icon.src = `https://openweathermap.org/img/wn/${weather.icon}@2x.png`;
  elements.icon.alt = `${description} icon`;

  updateTheme(weather.main);
}

function updateTheme(condition) {
  const theme = themeByCondition[condition] || "theme-default";

  elements.body.className = theme;
}

async function getForecast(lat, lon) {
  const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${apiKey}`;

  try {
    const data = await fetchWeather(forecastUrl);
    renderForecast(buildDailyForecast(data.list));
    elements.forecastHint.textContent = "Midday snapshots with daily highs and lows.";
  } catch (error) {
    elements.forecast.innerHTML = "";
    elements.forecastHint.textContent = "Forecast is unavailable right now.";
    console.error(error);
  }
}

function buildDailyForecast(list) {
  const daily = new Map();

  list.forEach((item) => {
    const date = new Date(item.dt * 1000);
    const key = date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });

    if (!daily.has(key)) {
      daily.set(key, []);
    }

    daily.get(key).push(item);
  });

  return Array.from(daily.entries()).slice(0, 5).map(([label, items]) => {
    const temps = items.map((item) => item.main.temp);
    const displayItem = items.reduce((closest, item) => {
      const hour = new Date(item.dt * 1000).getHours();
      const closestHour = new Date(closest.dt * 1000).getHours();

      return Math.abs(hour - 12) < Math.abs(closestHour - 12) ? item : closest;
    }, items[0]);

    return {
      label,
      high: Math.round(Math.max(...temps)),
      low: Math.round(Math.min(...temps)),
      icon: displayItem.weather[0].icon,
      description: displayItem.weather[0].description,
    };
  });
}

function renderForecast(days) {
  elements.forecast.innerHTML = "";

  days.forEach((day) => {
    const card = document.createElement("article");
    card.className = "forecast-card";

    const date = document.createElement("p");
    date.textContent = day.label;

    const icon = document.createElement("img");
    icon.src = `https://openweathermap.org/img/wn/${day.icon}.png`;
    icon.alt = `${day.description} icon`;

    const temp = document.createElement("strong");
    temp.textContent = `${day.high}° / ${day.low}°`;

    card.append(date, icon, temp);
    elements.forecast.appendChild(card);
  });
}

elements.searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  getWeather();
});

elements.locationButton.addEventListener("click", getLocation);

const lastCity = localStorage.getItem("lastCity");

if (lastCity) {
  elements.cityInput.value = lastCity;
  getWeather();
}
