import React, { useState, useEffect } from 'react';
import {
  GitFork,
  AlertOctagon,
  RotateCcw,
  Compass,
  Clock,
  ShieldAlert,
  CheckCircle2,
  Car,
  AlertTriangle,
  RefreshCw,
  Navigation,
  ArrowRight,
  TrendingUp,
  MapPin,
  Flame,
  Radio
} from 'lucide-react';
import MapView, { toLatLng } from '../components/MapView';
import { useApp } from '../context/AppContext';
import { simulationApi, publicApi } from '../services/api';

export default function DynamicRouting() {
  const {
    roadGraph,
    activeJourney,
    refreshAllData,
    currentUser,
    emergencies = []
  } = useApp();

  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [selectedEdge, setSelectedEdge] = useState({
    u: 'N7',
    v: 'N6',
    name: 'East Corridor ➔ Heart Hospital Gate'
  });
  const [isBlocked, setIsBlocked] = useState(false);
  const [trafficFactor, setTrafficFactor] = useState(1.0);
  const [loading, setLoading] = useState(false);
  const [simulationResponse, setSimulationResponse] = useState(null);
  const [selectedEdgeCurve, setSelectedEdgeCurve] = useState([]);

  // Load road network from backend
  const loadNetwork = async () => {
    try {
      setLoading(true);
      const data = await publicApi.getMapData();
      if (data) {
        setNodes(data.nodes || []);
        setEdges(data.edges || []);
        // Check if currently selected edge is blocked in graph
        const currEdge = (data.edges || []).find(
          ed => (ed.u === selectedEdge.u && ed.v === selectedEdge.v) ||
                (ed.u === selectedEdge.v && ed.v === selectedEdge.u)
        );
        if (currEdge) {
          setIsBlocked(Boolean(currEdge.is_blocked));
          setTrafficFactor(currEdge.traffic_factor ?? 1.0);
        }
      }
    } catch (e) {
      console.warn('Using local graph fallback', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNetwork();
  }, [selectedEdge.u, selectedEdge.v]);

  // Quick Presets on Critical Arterials
  const quickEdgePresets = [
    { u: 'N7', v: 'N6', name: 'East Corridor ➔ Heart Hospital Gate', corridor: 'Cardiac Expressway' },
    { u: 'N15', v: 'N8', name: 'Parkway ➔ Trauma Emergency Square', corridor: 'Level-1 Trauma Arterial' },
    { u: 'N1', v: 'N2', name: 'Central Main Street', corridor: 'Central Commercial Hub' },
    { u: 'N3', v: 'N4', name: 'North Ring Expressway', corridor: 'North Metro Beltway' },
    { u: 'N10', v: 'N11', name: 'South Civic Link Avenue', corridor: 'South Valley Gateway' }
  ];

  // Execute Roadblock Simulation via Backend API
  const handleToggleRoadblock = async (blockedStatus) => {
    try {
      setLoading(true);
      const res = await simulationApi.toggleRoadblock(
        selectedEdge.u,
        selectedEdge.v,
        blockedStatus,
        'Tanker collision and emergency road maintenance'
      );
      setIsBlocked(blockedStatus);
      setSimulationResponse(res);
      await loadNetwork();
      await refreshAllData();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to simulate roadblock. Ensure backend is running.');
    } finally {
      setLoading(false);
    }
  };

  // Execute Traffic Congestion via Backend API
  const handleSetTraffic = async (factor) => {
    try {
      setLoading(true);
      const res = await simulationApi.updateTraffic(selectedEdge.u, selectedEdge.v, factor);
      setTrafficFactor(factor);
      setSimulationResponse(res);
      await loadNetwork();
      await refreshAllData();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to update traffic congestion.');
    } finally {
      setLoading(false);
    }
  };

  // Coordinates of selected edge
  const uNodeObj = nodes.find(n => n.id === selectedEdge.u);
  const vNodeObj = nodes.find(n => n.id === selectedEdge.v);

  // Fetch real street coordinates between selected nodes for crisp road rendering
  useEffect(() => {
    if (!uNodeObj || !vNodeObj) return;
    const fetchEdgePolyline = async () => {
      try {
        const uLat = uNodeObj.lat;
        const uLon = uNodeObj.lon;
        const vLat = vNodeObj.lat;
        const vLon = vNodeObj.lon;
        const res = await fetch(
          `https://router.project-osrm.org/route/v1/driving/${uLon},${uLat};${vLon},${vLat}?overview=full&geometries=geojson`
        );
        if (res.ok) {
          const data = await res.json();
          if (data.routes?.[0]?.geometry?.coordinates) {
            const pts = data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
            setSelectedEdgeCurve(pts);
            return;
          }
        }
      } catch (_) {}
      setSelectedEdgeCurve([toLatLng(uNodeObj), toLatLng(vNodeObj)]);
    };
    fetchEdgePolyline();
  }, [selectedEdge.u, selectedEdge.v, uNodeObj, vNodeObj]);

  const targetEdgePolyline =
    selectedEdgeCurve.length > 0
      ? selectedEdgeCurve
      : uNodeObj && vNodeObj
      ? [toLatLng(uNodeObj), toLatLng(vNodeObj)]
      : [];

  // Active Emergency & Rerouted Information
  const activeEmergency =
    simulationResponse?.rerouted_incidents?.[0] ||
    emergencies.find(e => e.journey_stage !== 'COMPLETED' && e.journey_stage !== 'CANCELLED') ||
    activeJourney?.emergency;

  const activeRoute =
    activeEmergency?.journey_stage === 'STAGE_2_PATIENT_TO_HOSPITAL'
      ? activeEmergency?.stage2_route
      : activeEmergency?.stage1_route || activeJourney?.pickupRoute;

  const isRerouted = Boolean(activeRoute?.is_rerouted);
  const activePolyline = (activeRoute?.coordinates || []).map(toLatLng).filter(Boolean);

  // Markers
  const markers = [];

  // Node U Marker
  if (uNodeObj) {
    markers.push({
      id: 'NODE_U',
      title: `Node ${uNodeObj.id}: ${uNodeObj.name}`,
      subtitle: isBlocked ? 'ROADBLOCK ORIGIN (ACCESS BLOCKED)' : 'Road Intersection',
      coords: toLatLng(uNodeObj),
      type: isBlocked ? 'block' : 'station'
    });
  }

  // Node V Marker
  if (vNodeObj) {
    markers.push({
      id: 'NODE_V',
      title: `Node ${vNodeObj.id}: ${vNodeObj.name}`,
      subtitle: isBlocked ? 'ROADBLOCK TERMINUS (ACCESS BLOCKED)' : 'Road Intersection',
      coords: toLatLng(vNodeObj),
      type: isBlocked ? 'block' : 'hospital'
    });
  }

  // Active Emergency Patient Marker if present
  if (activeEmergency?.pickup_coordinate) {
    markers.push({
      id: 'EMG_SCENE',
      title: `Emergency Incident: ${activeEmergency.patient_name || 'Active Call'}`,
      subtitle: activeEmergency.pickup_address || 'Incident Scene',
      coords: [activeEmergency.pickup_coordinate.lat, activeEmergency.pickup_coordinate.lon],
      type: 'patient'
    });
  }

  // Blocked Route Coordinates: Show all edges currently blocked
  const allBlockedPolylines = [];
  if (isBlocked && targetEdgePolyline.length > 0) {
    allBlockedPolylines.push(...targetEdgePolyline);
  }

  // Polylines to pass to MapView:
  // - routeCoords: Blue primary route (or baseline if not detoured)
  // - blockedRouteCoords: Dashed Red blocked edge
  // - alternativeRouteCoords: Emerald Green detour bypass
  const mapRouteCoords = !isRerouted ? activePolyline : [];
  const mapAltRouteCoords = isRerouted ? activePolyline : [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 font-sans">
      {/* Top Header */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="p-1.5 rounded-lg bg-orange-100 text-orange-700">
              <GitFork className="w-5 h-5 text-orange-600" />
            </span>
            <span className="text-[11px] font-black uppercase tracking-wider text-orange-700 bg-orange-50 px-2.5 py-1 rounded-md">
              DYNAMIC BIDIRECTIONAL A*-DEC DETOUR ENGINE
            </span>
          </div>
          <h1 className="text-2xl font-black text-[#102A43] tracking-tight mt-1">
            Real-Time Road Recalculation Engine
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Simulate sudden roadblocks or severe congestion. The backend intercepts active routes and triggers instantaneous Bidirectional A* bypass detours.
          </p>
        </div>

        <button
          onClick={loadNetwork}
          className="flex items-center space-x-2 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
          <span>Refresh Graph</span>
        </button>
      </div>

      {/* Control Strip & Map Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Simulation Controls */}
        <div className="lg:col-span-5 space-y-6">
          {/* Step 1: Select Segment */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
            <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider pb-2 border-b border-slate-100 flex items-center justify-between">
              <span>1. Select Road Segment to Obstruct</span>
              <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                {edges.length} Edges in Graph
              </span>
            </h3>

            {/* Quick 1-Click Presets */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-slate-500 uppercase">Popular Arterials:</p>
              <div className="space-y-1.5">
                {quickEdgePresets.map(preset => {
                  const isSelected = selectedEdge.u === preset.u && selectedEdge.v === preset.v;
                  const edgeBlocked = edges.some(
                    e => ((e.u === preset.u && e.v === preset.v) || (e.u === preset.v && e.v === preset.u)) && e.is_blocked
                  );

                  return (
                    <button
                      key={`${preset.u}-${preset.v}`}
                      onClick={() => {
                        setSelectedEdge(preset);
                        setIsBlocked(edgeBlocked);
                      }}
                      className={`w-full text-left p-2.5 rounded-xl border text-xs font-semibold transition flex items-center justify-between ${
                        isSelected
                          ? 'bg-blue-50/80 border-blue-400 text-blue-900 ring-2 ring-blue-500/10'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="truncate pr-2">
                        <span className="block truncate">{preset.name}</span>
                        <span className="text-[10px] text-slate-400">{preset.corridor}</span>
                      </div>
                      <div className="flex items-center space-x-1.5 shrink-0">
                        {edgeBlocked && (
                          <span className="text-[9px] font-black bg-red-100 text-red-700 px-1.5 py-0.5 rounded">
                            BLOCKED
                          </span>
                        )}
                        <span className="font-mono text-[10px] bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-600">
                          {preset.u} ➔ {preset.v}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Manual Edge Dropdown */}
            <div className="pt-2">
              <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
                Or Pick from All Network Edges ({edges.length} total):
              </label>
              <select
                value={`${selectedEdge.u}-${selectedEdge.v}`}
                onChange={(e) => {
                  const [u, v] = e.target.value.split('-');
                  const edgeObj = edges.find(ed => (ed.u === u && ed.v === v) || (ed.u === v && ed.v === u));
                  setSelectedEdge({ u, v, name: edgeObj?.road_name || `${u} <-> ${v}` });
                  setIsBlocked(edgeObj?.is_blocked || false);
                }}
                className="w-full py-2.5 px-3 rounded-xl border border-slate-300 text-xs font-semibold focus:ring-2 focus:ring-blue-500/20 bg-slate-50"
              >
                {edges.map((e, idx) => (
                  <option key={idx} value={`${e.u}-${e.v}`}>
                    {e.road_name} ({e.u} ➔ {e.v}) {e.is_blocked ? '[BLOCKED]' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Step 2: Inject Condition */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
            <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider pb-2 border-b border-slate-100 flex items-center justify-between">
              <span>2. Inject Condition onto {selectedEdge.u} ➔ {selectedEdge.v}</span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                isBlocked ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
              }`}>
                {isBlocked ? 'STATUS: CLOSED' : 'STATUS: OPEN'}
              </span>
            </h3>

            {/* Roadblock Action */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 block">Road Obstruction Simulation:</span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  disabled={loading}
                  onClick={() => handleToggleRoadblock(true)}
                  className={`py-3 px-3 rounded-xl font-bold text-xs shadow-md transition flex items-center justify-center space-x-1.5 disabled:opacity-50 ${
                    isBlocked
                      ? 'bg-red-700 text-white ring-2 ring-red-400'
                      : 'bg-red-600 hover:bg-red-700 text-white'
                  }`}
                >
                  <AlertOctagon className="w-4 h-4" />
                  <span>Block Road (Cost=∞)</span>
                </button>

                <button
                  disabled={loading}
                  onClick={() => handleToggleRoadblock(false)}
                  className="py-3 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition flex items-center justify-center space-x-1.5 disabled:opacity-50"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Clear Obstacle</span>
                </button>
              </div>
            </div>

            {/* Traffic Congestion Multiplier */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Traffic Speed Multiplier:</span>
                <span className="text-[11px] font-extrabold text-blue-700 font-mono">
                  {trafficFactor}x Speed
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs font-bold">
                <button
                  onClick={() => handleSetTraffic(1.0)}
                  className={`py-2 px-2 rounded-xl border transition text-center ${
                    trafficFactor === 1.0
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                  }`}
                >
                  1.0x (Free)
                </button>
                <button
                  onClick={() => handleSetTraffic(0.5)}
                  className={`py-2 px-2 rounded-xl border transition text-center ${
                    trafficFactor === 0.5
                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                  }`}
                >
                  0.5x (Moderate)
                </button>
                <button
                  onClick={() => handleSetTraffic(0.2)}
                  className={`py-2 px-2 rounded-xl border transition text-center ${
                    trafficFactor === 0.2
                      ? 'bg-red-600 text-white border-red-600 shadow-xs'
                      : 'bg-red-50 hover:bg-red-100 text-red-800 border-red-200'
                  }`}
                >
                  0.2x (Gridlock)
                </button>
              </div>
            </div>

            {/* Simulation Feedback Card */}
            {simulationResponse && (
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-2xl text-blue-900 text-xs space-y-1.5 shadow-xs">
                <p className="font-bold flex items-center space-x-1.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{simulationResponse.message}</span>
                </p>
                {simulationResponse.rerouted_incidents_count !== undefined && (
                  <p className="text-[11px] text-blue-800 font-semibold flex items-center space-x-1">
                    <Radio className="w-3.5 h-3.5 text-blue-600 animate-pulse shrink-0" />
                    <span>
                      {simulationResponse.rerouted_incidents_count} active emergency call(s) automatically detoured!
                    </span>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Map & Real-time Detour Polyline */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
              <Compass className="w-4 h-4 text-blue-600" />
              <span>Spatial Graph & Reroute Visualization</span>
            </h3>
            <span className="text-xs font-mono font-bold text-slate-500">
              Target Segment: {selectedEdge.u} ➔ {selectedEdge.v}
            </span>
          </div>

          <MapView
            markers={markers}
            routeCoords={mapRouteCoords}
            blockedRouteCoords={allBlockedPolylines}
            alternativeRouteCoords={mapAltRouteCoords}
            height="460px"
          />

          {/* Real-time Detour Telemetry Strip */}
          {activeRoute && (
            <div className="grid grid-cols-3 gap-3 text-center text-xs pt-1">
              <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 text-[10px] uppercase font-bold block">Algorithm</span>
                <span className="font-extrabold text-slate-800 text-xs truncate block" title={activeRoute.algorithm}>
                  {activeRoute.algorithm?.includes('Bidirectional A*') ? 'Bidirectional A*-DEC' : 'OSRM Live'}
                </span>
              </div>
              <div className={`p-2.5 rounded-xl border ${isRerouted ? 'bg-emerald-50 border-emerald-200' : 'bg-blue-50 border-blue-200'}`}>
                <span className={`text-[10px] uppercase font-bold block ${isRerouted ? 'text-emerald-700' : 'text-blue-700'}`}>
                  {isRerouted ? 'Detoured Distance' : 'Distance'}
                </span>
                <span className={`font-extrabold text-sm ${isRerouted ? 'text-emerald-900' : 'text-blue-900'}`}>
                  {activeRoute.total_distance_km} km
                </span>
              </div>
              <div className={`p-2.5 rounded-xl border ${isRerouted ? 'bg-emerald-50 border-emerald-200' : 'bg-blue-50 border-blue-200'}`}>
                <span className={`text-[10px] uppercase font-bold block ${isRerouted ? 'text-emerald-700' : 'text-blue-700'}`}>
                  {isRerouted ? 'Detoured ETA' : 'Estimated Time'}
                </span>
                <span className={`font-extrabold text-sm ${isRerouted ? 'text-emerald-900' : 'text-blue-900'}`}>
                  {activeRoute.total_duration_minutes} mins
                </span>
              </div>
            </div>
          )}

          {/* Dynamic Detour Banner */}
          {isRerouted && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-start space-x-3 text-emerald-900 text-xs shadow-xs">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-black uppercase tracking-wider text-[11px] text-emerald-950 block">
                  Active Detour Engaged (Bypassing Blocked Segment)
                </span>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  {activeRoute?.reroute_reason || 'Ambulance successfully routed around obstruction with optimal travel time.'}
                </p>
              </div>
            </div>
          )}

          {/* Map Color Legend */}
          <div className="p-3 bg-slate-50 rounded-2xl text-xs space-y-1.5 text-slate-600 border border-slate-100">
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-full bg-blue-600 inline-block shrink-0" />
              <span><strong>Blue Line:</strong> Primary Direct Route (Clear Trajectory)</span>
            </div>
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block shrink-0" />
              <span><strong>Emerald Green Line:</strong> Dynamic Bidirectional A* Detour (Active Bypass)</span>
            </div>
            <div className="flex items-center space-x-2">
              <span className="w-3 h-3 rounded-full bg-red-600 inline-block shrink-0" />
              <span><strong>Dashed Red Line:</strong> Blocked road segment (Cost = ∞, Access Denied)</span>
            </div>
            <p className="text-[11px] text-slate-400 pt-1">
              When an ambulance route crosses a blocked segment, the system dynamically reroutes around the red line in milliseconds and updates telemetry.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
