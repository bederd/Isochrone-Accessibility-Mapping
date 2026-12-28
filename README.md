# Isochrone Accessibility Mapping

Browser-based spatial analysis tool for computing and visualizing multi-modal travel-time polygons (isochrones) and A-to-B transit routes against a local OpenTripPlanner (OTP) instance.

By running OTP locally over OpenStreetMap (`.pbf`) and GTFS (`.zip`) transit feeds, the app computes transit, walking, and driving reachability without paid external routing APIs.

## Capabilities

- **Isochrone Polygons:** Computes travel-time reachability layers for public transit, walking, and driving.
- **Point-to-Point Routing:** Click on the map to calculate multi-modal transit itineraries including walking transfers.
- **Local Execution:** Queries a local OTP Java server on port `8080`.

## Stack

- HTML5, Vanilla JavaScript (ES6+), CSS3
- Leaflet.js
- OpenTripPlanner (OTP) v1.5 (local backend)
- OpenStreetMap (`.pbf`) and GTFS (`.zip`) data

## Running Locally

### 1. Start the Local OTP Server
Requires Java and local map/GTFS files (`.pbf`, `.zip`, `.obj` are excluded from Git due to file size):

```bash
cd otp-server
java -Xmx4G -jar otp-1.5.0-shaded.jar --router default --server
```

### 2. Serve the Frontend

```bash
git clone https://github.com/bederd/Isochrone-Accessibility-Mapping.git
cd Isochrone-Accessibility-Mapping
python -m http.server 3000
```

Open `http://localhost:3000` with OTP listening on port `8080`.
