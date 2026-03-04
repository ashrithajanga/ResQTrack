import React, { useState, useEffect, useCallback, useRef } from "react";
import "@/App.css";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import axios from "axios";
import { 
  MapContainer, 
  TileLayer, 
  Marker, 
  Popup, 
  Circle,
  useMap,
  ZoomControl
} from "react-leaflet";
import L from "leaflet";
import MarkerClusterGroup from "react-leaflet-markercluster";
import "react-leaflet-markercluster/styles";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import { 
  AlertTriangle, 
  Flame, 
  Waves, 
  Activity, 
  MapPin, 
  Navigation, 
  Layers, 
  BarChart3,
  Mountain,
  Cloud,
  Target,
  Clock,
  Shield,
  Database,
  Filter,
  Eye,
  EyeOff
} from "lucide-react";
import { ScrollArea } from "./components/ui/scroll-area";
import { Button } from "./components/ui/button";
import { Badge } from "./components/ui/badge";
import { Separator } from "./components/ui/separator";
import { Switch } from "./components/ui/switch";

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

// Chart.js defaults for dark theme
ChartJS.defaults.color = "#A1A1AA";
ChartJS.defaults.borderColor = "#27272A";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Hot regions data
const HOT_REGIONS = [
  { name: "Japan", lat: 36.2048, lon: 138.2529 },
  { name: "Indonesia", lat: -0.7893, lon: 113.9213 },
  { name: "Himalayas", lat: 27.9881, lon: 86.9250 },
  { name: "Mediterranean", lat: 35.9375, lon: 14.3754 },
  { name: "West Coast USA", lat: 37.7749, lon: -122.4194 },
];

// Create custom marker icons
const createMarkerIcon = (severity, type) => {
  const colors = {
    severe: "#EF4444",
    moderate: "#F97316",
    mild: "#EAB308"
  };
  
  const sizes = {
    severe: 20,
    moderate: 16,
    mild: 12
  };
  
  const color = colors[severity] || colors.mild;
  const size = sizes[severity] || sizes.mild;
  
  return L.divIcon({
    className: `disaster-marker ${severity}`,
    html: `<div style="
      width: ${size}px;
      height: ${size}px;
      background: ${color};
      border-radius: 50%;
      border: 2px solid rgba(255,255,255,0.3);
      box-shadow: 0 0 ${size}px ${color}80;
    "></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
};

// User location marker
const userLocationIcon = L.divIcon({
  className: "user-marker",
  html: `<div class="user-marker"></div>`,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

// Get disaster icon component
const getDisasterIcon = (type) => {
  switch (type) {
    case "earthquake":
      return <Activity className="w-4 h-4" />;
    case "wildfire":
      return <Flame className="w-4 h-4" />;
    case "volcano":
      return <Mountain className="w-4 h-4" />;
    case "storm":
    case "weather":
      return <Cloud className="w-4 h-4" />;
    default:
      return <AlertTriangle className="w-4 h-4" />;
  }
};

// Calculate distance between two points (Haversine formula)
const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// Map controller component
const MapController = ({ userLocation, flyToLocation }) => {
  const map = useMap();
  
  useEffect(() => {
    if (flyToLocation) {
      map.flyTo([flyToLocation.lat, flyToLocation.lon], 8, {
        duration: 1.5
      });
    }
  }, [flyToLocation, map]);
  
  return null;
};

// Main Dashboard Component
function App() {
  const [disasters, setDisasters] = useState([]);
  const [statistics, setStatistics] = useState({ severe: 0, moderate: 0, mild: 0 });
  const [byType, setByType] = useState({});
  const [loading, setLoading] = useState(true);
  const [userLocation, setUserLocation] = useState(null);
  const [selectedDisaster, setSelectedDisaster] = useState(null);
  const [nearbyDisasters, setNearbyDisasters] = useState([]);
  const [nearestDistance, setNearestDistance] = useState(null);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [filters, setFilters] = useState({
    earthquake: true,
    wildfire: true,
    volcano: true,
    storm: true,
    weather: true
  });
  const [flyToLocation, setFlyToLocation] = useState(null);
  const mapRef = useRef(null);

  // Fetch disaster data
  const fetchDisasters = useCallback(async () => {
    try {
      setLoading(true);
      const response = await axios.get(`${API}/all-disasters`);
      const data = response.data;
      
      setDisasters(data.disasters || []);
      setStatistics(data.statistics || { severe: 0, moderate: 0, mild: 0 });
      setByType(data.by_type || {});
      
      // Calculate nearby disasters if user location exists
      if (userLocation) {
        updateNearbyDisasters(data.disasters || [], userLocation);
      }
    } catch (error) {
      console.error("Error fetching disasters:", error);
    } finally {
      setLoading(false);
    }
  }, [userLocation]);

  // Update nearby disasters calculation
  const updateNearbyDisasters = (disasterList, location) => {
    const nearby = disasterList
      .map(d => ({
        ...d,
        distance: calculateDistance(location.lat, location.lon, d.latitude, d.longitude)
      }))
      .filter(d => d.distance <= 500)
      .sort((a, b) => a.distance - b.distance);
    
    setNearbyDisasters(nearby);
    
    if (nearby.length > 0) {
      setNearestDistance(nearby[0].distance);
    } else if (disasterList.length > 0) {
      const allWithDistance = disasterList
        .map(d => ({
          ...d,
          distance: calculateDistance(location.lat, location.lon, d.latitude, d.longitude)
        }))
        .sort((a, b) => a.distance - b.distance);
      setNearestDistance(allWithDistance[0].distance);
    }
  };

  // Get user location
  useEffect(() => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const loc = {
            lat: position.coords.latitude,
            lon: position.coords.longitude
          };
          setUserLocation(loc);
        },
        (error) => {
          console.log("Geolocation error:", error);
          // Default to San Francisco if geolocation fails
          setUserLocation({ lat: 37.7749, lon: -122.4194 });
        }
      );
    }
  }, []);

  // Fetch data on mount and every 60 seconds
  useEffect(() => {
    fetchDisasters();
    const interval = setInterval(fetchDisasters, 60000);
    return () => clearInterval(interval);
  }, [fetchDisasters]);

  // Update nearby when user location or disasters change
  useEffect(() => {
    if (userLocation && disasters.length > 0) {
      updateNearbyDisasters(disasters, userLocation);
    }
  }, [userLocation, disasters]);

  // Handle disaster marker click
  const handleDisasterClick = (disaster) => {
    setSelectedDisaster(disaster);
  };

  // Handle hot region click
  const handleHotRegionClick = (region) => {
    setFlyToLocation(region);
  };

  // Toggle filter
  const toggleFilter = (type) => {
    setFilters(prev => ({ ...prev, [type]: !prev[type] }));
  };

  // Filter disasters based on active filters
  const filteredDisasters = disasters.filter(d => {
    if (d.type === "storm" || d.type === "weather") {
      return filters.storm || filters.weather;
    }
    return filters[d.type];
  });

  // Chart data
  const magnitudeChartData = {
    labels: ["0-2", "2-4", "4-6", "6-8", "8+"],
    datasets: [{
      label: "Magnitude Distribution",
      data: [
        disasters.filter(d => d.severity_value < 2).length,
        disasters.filter(d => d.severity_value >= 2 && d.severity_value < 4).length,
        disasters.filter(d => d.severity_value >= 4 && d.severity_value < 6).length,
        disasters.filter(d => d.severity_value >= 6 && d.severity_value < 8).length,
        disasters.filter(d => d.severity_value >= 8).length,
      ],
      backgroundColor: ["#EAB308", "#EAB308", "#F97316", "#EF4444", "#EF4444"],
      borderRadius: 4,
    }]
  };

  const typeChartData = {
    labels: ["Earthquakes", "Storms", "Wildfires", "Volcanoes"],
    datasets: [{
      data: [
        byType.earthquake || 0,
        (byType.storm || 0),
        byType.wildfire || 0,
        byType.volcano || 0
      ],
      backgroundColor: ["#EF4444", "#3B82F6", "#F97316", "#EAB308"],
      borderWidth: 0,
    }]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
    },
    scales: {
      x: { grid: { display: false } },
      y: { grid: { color: "#27272A" } }
    }
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
    },
    cutout: "60%",
  };

  return (
    <div className="app-container" data-testid="app-container">
      {/* Sidebar */}
      <aside className="sidebar" data-testid="sidebar">
        <div className="sidebar-header">
          <h1 className="sidebar-title" data-testid="app-title">
            <span className="text-red-500">ResQ</span>Track
          </h1>
          <p className="sidebar-subtitle">Real-Time Disaster Monitoring</p>
        </div>
        
        <ScrollArea className="sidebar-content">
          {/* User Location Section */}
          <div className="sidebar-section">
            <h2 className="section-title">
              <Navigation className="text-blue-500" />
              Your Location
            </h2>
            <div className="info-card" data-testid="user-location-card">
              {userLocation ? (
                <>
                  <div className="info-row">
                    <span className="info-label">Latitude</span>
                    <span className="info-value">{userLocation.lat.toFixed(4)}°</span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">Longitude</span>
                    <span className="info-value">{userLocation.lon.toFixed(4)}°</span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">Nearest Disaster</span>
                    <span className="info-value text-severe">
                      {nearestDistance ? `${nearestDistance.toFixed(0)} km` : "N/A"}
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-zinc-500 text-sm">Detecting location...</p>
              )}
            </div>
          </div>

          <Separator className="my-4 bg-zinc-800" />

          {/* Disaster Details Section */}
          <div className="sidebar-section">
            <h2 className="section-title">
              <AlertTriangle className="text-red-500" />
              Disaster Details
            </h2>
            {selectedDisaster ? (
              <div className="info-card disaster-detail" data-testid="disaster-detail-card">
                <div className="flex items-center gap-2 mb-3">
                  <Badge 
                    variant="outline" 
                    className={`disaster-type-badge ${
                      selectedDisaster.type === "earthquake" ? "border-red-500 text-red-500" :
                      selectedDisaster.type === "wildfire" ? "border-orange-500 text-orange-500" :
                      selectedDisaster.type === "volcano" ? "border-yellow-500 text-yellow-500" :
                      "border-blue-500 text-blue-500"
                    }`}
                  >
                    {getDisasterIcon(selectedDisaster.type)}
                    {selectedDisaster.type}
                  </Badge>
                </div>
                
                <h3 className="text-sm font-semibold text-white mb-3 leading-tight">
                  {selectedDisaster.name}
                </h3>
                
                <div className="info-row">
                  <span className="info-label">Location</span>
                  <span className="info-value text-xs">{selectedDisaster.location_name || "Unknown"}</span>
                </div>
                <div className="info-row">
                  <span className="info-label">Time</span>
                  <span className="info-value text-xs">
                    {new Date(selectedDisaster.time).toLocaleString()}
                  </span>
                </div>
                <div className="info-row">
                  <span className="info-label">Severity</span>
                  <span className={`info-value text-${selectedDisaster.severity}`}>
                    {selectedDisaster.severity_value.toFixed(1)}
                  </span>
                </div>
                <div className="info-row">
                  <span className="info-label">Credibility</span>
                  <span className="info-value">{selectedDisaster.credibility}%</span>
                </div>
                <div className="info-row">
                  <span className="info-label">Source</span>
                  <span className="info-value">{selectedDisaster.source}</span>
                </div>
                
                <div className={`severity-indicator bg-${selectedDisaster.severity} border-${selectedDisaster.severity}`}>
                  <div className={`severity-dot bg-${selectedDisaster.severity === "severe" ? "[#EF4444]" : selectedDisaster.severity === "moderate" ? "[#F97316]" : "[#EAB308]"}`} 
                       style={{ backgroundColor: selectedDisaster.severity === "severe" ? "#EF4444" : selectedDisaster.severity === "moderate" ? "#F97316" : "#EAB308" }}></div>
                  <span className={`text-xs font-semibold uppercase ${
                    selectedDisaster.severity === "severe" ? "text-red-400" :
                    selectedDisaster.severity === "moderate" ? "text-orange-400" : "text-yellow-400"
                  }`}>
                    {selectedDisaster.severity} Alert
                  </span>
                </div>
              </div>
            ) : (
              <div className="info-card">
                <p className="text-zinc-500 text-sm text-center py-4">
                  Click a marker on the map to view details
                </p>
              </div>
            )}
          </div>

          <Separator className="my-4 bg-zinc-800" />

          {/* Hot Regions Section */}
          <div className="sidebar-section">
            <h2 className="section-title">
              <Target className="text-orange-500" />
              Hot Regions
            </h2>
            {HOT_REGIONS.map((region, index) => (
              <div 
                key={index}
                className="hot-region-item"
                onClick={() => handleHotRegionClick(region)}
                data-testid={`hot-region-${region.name.toLowerCase().replace(/\s+/g, '-')}`}
              >
                <div className="hot-region-dot"></div>
                <span className="hot-region-name">{region.name}</span>
                <MapPin className="w-4 h-4 text-zinc-500" />
              </div>
            ))}
          </div>

          <Separator className="my-4 bg-zinc-800" />

          {/* Statistics Section */}
          <div className="sidebar-section">
            <h2 className="section-title">
              <BarChart3 className="text-blue-500" />
              Statistics
            </h2>
            <div className="stats-grid" data-testid="statistics-grid">
              <div className="stat-card" data-testid="stat-total">
                <div className="stat-value text-white">{disasters.length}</div>
                <div className="stat-label">Total</div>
              </div>
              <div className="stat-card stat-card-severe" data-testid="stat-severe">
                <div className="stat-value text-severe">{statistics.severe}</div>
                <div className="stat-label">Severe</div>
              </div>
              <div className="stat-card stat-card-moderate" data-testid="stat-moderate">
                <div className="stat-value text-moderate">{statistics.moderate}</div>
                <div className="stat-label">Moderate</div>
              </div>
              <div className="stat-card stat-card-mild" data-testid="stat-mild">
                <div className="stat-value text-mild">{statistics.mild}</div>
                <div className="stat-label">Mild</div>
              </div>
            </div>
          </div>
        </ScrollArea>
      </aside>

      {/* Map Container */}
      <main className="map-container" data-testid="map-container">
        {loading && (
          <div className="loading-overlay" data-testid="loading-overlay">
            <div className="loading-spinner"></div>
            <p className="loading-text">Loading disaster data...</p>
          </div>
        )}

        {/* Filter Chips */}
        <div className="filter-chips" data-testid="filter-chips">
          <button 
            className={`filter-chip ${filters.earthquake ? 'active' : ''}`}
            onClick={() => toggleFilter('earthquake')}
            data-testid="filter-earthquake"
          >
            <Activity className="filter-chip-icon text-red-500" />
            Earthquakes
          </button>
          <button 
            className={`filter-chip ${filters.storm || filters.weather ? 'active' : ''}`}
            onClick={() => { toggleFilter('storm'); toggleFilter('weather'); }}
            data-testid="filter-storm"
          >
            <Cloud className="filter-chip-icon text-blue-500" />
            Storms
          </button>
          <button 
            className={`filter-chip ${filters.wildfire ? 'active' : ''}`}
            onClick={() => toggleFilter('wildfire')}
            data-testid="filter-wildfire"
          >
            <Flame className="filter-chip-icon text-orange-500" />
            Wildfires
          </button>
          <button 
            className={`filter-chip ${filters.volcano ? 'active' : ''}`}
            onClick={() => toggleFilter('volcano')}
            data-testid="filter-volcano"
          >
            <Mountain className="filter-chip-icon text-yellow-500" />
            Volcanoes
          </button>
        </div>

        {/* Nearby Disasters Badge */}
        {nearbyDisasters.length > 0 && (
          <div className="nearby-badge" data-testid="nearby-disasters-badge">
            <AlertTriangle className="w-4 h-4" />
            {nearbyDisasters.length} Disaster{nearbyDisasters.length > 1 ? 's' : ''} within 500km
          </div>
        )}

        {/* Map Controls */}
        <div className="map-controls" data-testid="map-controls">
          <button 
            className={`map-control-btn ${showHeatmap ? 'active' : ''}`}
            onClick={() => setShowHeatmap(!showHeatmap)}
            data-testid="heatmap-toggle"
          >
            <Layers className="w-4 h-4" />
            {showHeatmap ? 'Hide Heatmap' : 'Show Heatmap'}
          </button>
          {userLocation && (
            <button 
              className="map-control-btn"
              onClick={() => setFlyToLocation(userLocation)}
              data-testid="center-location-btn"
            >
              <Navigation className="w-4 h-4" />
              My Location
            </button>
          )}
        </div>

        {/* Leaflet Map */}
        <MapContainer
          center={userLocation ? [userLocation.lat, userLocation.lon] : [20, 0]}
          zoom={3}
          className="map-wrapper"
          zoomControl={false}
          ref={mapRef}
        >
          <ZoomControl position="bottomright" />
          <TileLayer
            url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          />
          
          <MapController userLocation={userLocation} flyToLocation={flyToLocation} />

          {/* User Location Marker */}
          {userLocation && (
            <>
              <Marker 
                position={[userLocation.lat, userLocation.lon]} 
                icon={userLocationIcon}
              >
                <Popup>
                  <div className="text-center">
                    <strong className="text-blue-400">Your Location</strong>
                    <br />
                    <span className="font-mono text-xs">
                      {userLocation.lat.toFixed(4)}°, {userLocation.lon.toFixed(4)}°
                    </span>
                  </div>
                </Popup>
              </Marker>
              
              {/* 500km Radius Circle */}
              <Circle
                center={[userLocation.lat, userLocation.lon]}
                radius={500000}
                pathOptions={{
                  color: "#3B82F6",
                  fillColor: "#3B82F6",
                  fillOpacity: 0.05,
                  weight: 1,
                  dashArray: "5, 5"
                }}
              />
            </>
          )}

          {/* Disaster Markers with Clustering */}
          <MarkerClusterGroup
            chunkedLoading
            showCoverageOnHover={false}
            spiderfyOnMaxZoom={true}
            maxClusterRadius={50}
          >
            {filteredDisasters.map((disaster) => (
              <Marker
                key={disaster.id}
                position={[disaster.latitude, disaster.longitude]}
                icon={createMarkerIcon(disaster.severity, disaster.type)}
                eventHandlers={{
                  click: () => handleDisasterClick(disaster),
                }}
              >
                <Popup>
                  <div className="min-w-[200px]">
                    <div className="flex items-center gap-2 mb-2">
                      {getDisasterIcon(disaster.type)}
                      <span className="font-semibold text-xs uppercase">{disaster.type}</span>
                    </div>
                    <h4 className="font-medium text-sm mb-2 leading-tight">{disaster.name}</h4>
                    <div className="text-xs space-y-1 text-zinc-400">
                      <div>Severity: <span className={`text-${disaster.severity}`}>{disaster.severity_value.toFixed(1)}</span></div>
                      <div>Time: {new Date(disaster.time).toLocaleString()}</div>
                      <div>Source: {disaster.source}</div>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MarkerClusterGroup>

          {/* Heatmap visualization using circles */}
          {showHeatmap && filteredDisasters.map((disaster) => (
            <Circle
              key={`heat-${disaster.id}`}
              center={[disaster.latitude, disaster.longitude]}
              radius={disaster.severity_value * 50000}
              pathOptions={{
                color: disaster.severity === "severe" ? "#EF4444" :
                       disaster.severity === "moderate" ? "#F97316" : "#EAB308",
                fillColor: disaster.severity === "severe" ? "#EF4444" :
                           disaster.severity === "moderate" ? "#F97316" : "#EAB308",
                fillOpacity: 0.2,
                weight: 0,
              }}
            />
          ))}
        </MapContainer>

        {/* Analytics Panel */}
        <div className="analytics-panel" data-testid="analytics-panel">
          <div className="chart-container" data-testid="magnitude-chart">
            <h4 className="chart-title">Magnitude Distribution</h4>
            <Bar data={magnitudeChartData} options={chartOptions} />
          </div>
          <div className="chart-container" data-testid="type-chart">
            <h4 className="chart-title">Disaster Types</h4>
            <Doughnut data={typeChartData} options={doughnutOptions} />
          </div>
          <div className="chart-container" data-testid="severity-chart">
            <h4 className="chart-title">Severity Overview</h4>
            <Bar 
              data={{
                labels: ["Severe", "Moderate", "Mild"],
                datasets: [{
                  data: [statistics.severe, statistics.moderate, statistics.mild],
                  backgroundColor: ["#EF4444", "#F97316", "#EAB308"],
                  borderRadius: 4,
                }]
              }} 
              options={chartOptions} 
            />
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
