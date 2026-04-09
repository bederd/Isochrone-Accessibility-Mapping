// Map Initialization
let centerCoords = [40.9893, 29.0256];
const map = L.map('map').setView(centerCoords, 13);

// OSM Base Map
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

// Marker at center (Draggable)
const marker = L.marker(centerCoords, { draggable: true }).addTo(map)
    .bindPopup('<b>Merkez Noktası</b><br>Sürükleyip değiştirebilirsiniz.')
    .openPopup();

marker.on('dragend', function (e) {
    const position = marker.getLatLng();
    centerCoords = [position.lat, position.lng];
    marker.openPopup();
});

// Local OTP Server running on port 8080 (No API Keys needed!)
const OTP_URL = "http://localhost:8080/otp/routers/default";

// State
let currentIsochrone = null;

// UI Elements
const modeSelect = document.getElementById('mode-select');
const timeInput = document.getElementById('time-input');
const calculateBtn = document.getElementById('calculate-btn');
const errorMessage = document.getElementById('error-message');

const routingPanel = document.getElementById('routing-panel');
const routingSummary = document.getElementById('routing-summary');
const routingInstructions = document.getElementById('routing-instructions');
const closeRoutingBtn = document.getElementById('close-routing-btn');

closeRoutingBtn.addEventListener('click', () => {
    routingPanel.classList.add('hidden');
    if (currentRoute) {
        map.removeLayer(currentRoute);
        currentRoute = null;
    }
});

// Colors based on mode
function getColorForMode(mode) {
    switch (mode) {
        case 'transit': return '#800080'; // Purple
        case 'drive': return '#FFA500';   // Orange
        case 'walk': return '#008000';    // Green
        default: return '#3388ff';
    }
}

function showError(msg) {
    errorMessage.textContent = msg;
    errorMessage.classList.remove('hidden');
}

function hideError() {
    errorMessage.textContent = '';
    errorMessage.classList.add('hidden');
}

// Polyline decoder for OTP format
function decodePolyline(str, precision) {
    var index = 0, lat = 0, lng = 0, coordinates = [], shift, result, byte = null,
        latitude_change, longitude_change, factor = Math.pow(10, Number.isInteger(precision) ? precision : 5);
    while (index < str.length) {
        byte = null; shift = 0; result = 0;
        do { byte = str.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20); latitude_change = ((result & 1) ? ~(result >> 1) : (result >> 1)); shift = 0; result = 0;
        do { byte = str.charCodeAt(index++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20); longitude_change = ((result & 1) ? ~(result >> 1) : (result >> 1)); lat += latitude_change; lng += longitude_change; coordinates.push([lat / factor, lng / factor]);
    }
    return coordinates;
}

async function fetchIsochrone(mode, timeRange) {
    hideError();
    calculateBtn.disabled = true;
    calculateBtn.textContent = 'Hesaplanıyor...';

    const lat = centerCoords[0];
    const lon = centerCoords[1];

    let otpMode = 'TRANSIT,WALK';
    if (mode === 'drive') otpMode = 'CAR';
    if (mode === 'walk') otpMode = 'WALK';

    const today = new Date();
    const dateStr = today.toISOString().split('T')[0];
    const timeStr = "12:00:00"; 
    
    const url = `${OTP_URL}/isochrone?fromPlace=${lat},${lon}&mode=${otpMode}&date=${dateStr}&time=${timeStr}&cutoffSec=${timeRange}`;

    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`OTP Sunucu Hatası (${response.status}): Sunucunun çalıştığından emin olun (port 8080).`);

        const data = await response.json();

        if (currentIsochrone) map.removeLayer(currentIsochrone);

        const color = getColorForMode(mode);
        currentIsochrone = L.geoJSON(data, {
            style: function (feature) {
                return { color: color, weight: 3, opacity: 0.8, fillOpacity: 0.25 };
            }
        }).addTo(map);

        map.fitBounds(currentIsochrone.getBounds(), { padding: [20, 20] });

    } catch (error) {
        console.error("OTP İzokron harita hatası:", error);
        showError("Local sunucu bağlantısı başarısız. Lütfen Terminalden OTP Sunucusunu (port 8080) başlattığınızdan emin olun.");
    } finally {
        calculateBtn.disabled = false;
        calculateBtn.textContent = 'İzokron Hesapla';
    }
}

// Routing Logic
let currentRoute = null;

async function fetchRoute(destinationLatLng) {
    const lat1 = centerCoords[0];
    const lon1 = centerCoords[1];
    const lat2 = destinationLatLng.lat;
    const lon2 = destinationLatLng.lng;
    const mode = modeSelect.value;

    let otpMode = 'TRANSIT,WALK';
    if (mode === 'drive') otpMode = 'CAR';
    if (mode === 'walk') otpMode = 'WALK';
    
    const today = new Date();
    const dateStr = today.toISOString().split('T')[0];
    const timeStr = "12:00:00"; 
    
    const url = `${OTP_URL}/plan?fromPlace=${lat1},${lon1}&toPlace=${lat2},${lon2}&mode=${otpMode}&date=${dateStr}&time=${timeStr}`;

    try {
        routingSummary.textContent = "Yerel Rota hesaplanıyor...";
        routingInstructions.innerHTML = "";
        routingPanel.classList.remove('hidden');

        const response = await fetch(url);
        if (!response.ok) throw new Error("Rota bilgisi alınamadı (Yerel Sunucu Hatası).");

        const data = await response.json();

        if (data.error || !data.plan || !data.plan.itineraries || data.plan.itineraries.length === 0) {
            throw new Error("Geçerli bir rotaya ulaşılamadı. Farklı bir mesafe veya mod deneyin.");
        }

        const itinerary = data.plan.itineraries[0];
        
        const totalDistance = (itinerary.walkDistance / 1000).toFixed(2);
        const totalTime = Math.round(itinerary.duration / 60);
        routingSummary.textContent = `Süre: ${totalTime} dk (Toplu ulaşım ağlarına göre)`;

        let latlngs = [];
        let html = "";
        let stepCount = 1;

        itinerary.legs.forEach((leg) => {
            if (leg.legGeometry && leg.legGeometry.points) {
                const decodedPoints = decodePolyline(leg.legGeometry.points, 5);
                latlngs.push(...decodedPoints);
            }

            if (leg.mode === 'WALK' || leg.mode === 'CAR') {
                html += `<div class="step-item"><b>${stepCount++}.</b> 🚶‍♂️ Yürü / Araba sür: ${(leg.distance).toFixed(0)}m (${leg.to.name || "Hedef"})</div>`;
            } else {
                html += `<div class="step-item"><b>${stepCount++}.</b> 🚌 ${leg.route} numaralı hatta bin (${leg.from.name}) ve (${leg.to.name}) durağında in.</div>`;
            }
        });

        routingInstructions.innerHTML = html || `<div class="step-item">Rota talimatı bulunamadı.</div>`;

        if (currentRoute) {
            map.removeLayer(currentRoute);
        }

        currentRoute = L.polyline(latlngs, {
            color: '#e74c3c', weight: 5, opacity: 0.9
        }).addTo(map);
    } catch (err) {
        console.error("Local Routing Hatası:", err);
        routingSummary.textContent = "Hata: " + err.message;
    }
}

map.on('click', function (e) {
    fetchRoute(e.latlng);
});

// Event Listeners
calculateBtn.addEventListener('click', () => {
    const selectedMode = modeSelect.value;

    let timeVal = parseInt(timeInput.value, 10);
    if (isNaN(timeVal) || timeVal <= 0) {
        timeVal = 30;
    }

    // OTP Local is basically unlimited, but limits memory. Let's cap at 180 min (3h)
    if (timeVal > 180) {
        alert("Sisteminizi (RAM) zorlamamak için local izokron üretimini 3 saat (180 dk) ile sınırladım...");
        timeVal = 180;
        timeInput.value = 180;
    }

    const selectedTime = timeVal * 60;
    fetchIsochrone(selectedMode, selectedTime);
});
