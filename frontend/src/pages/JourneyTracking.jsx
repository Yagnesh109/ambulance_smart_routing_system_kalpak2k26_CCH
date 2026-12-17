import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Radio,
  CheckCircle2,
  Clock,
  Compass,
  Ambulance,
  Building2,
  User,
  HeartPulse,
  Activity,
  AlertTriangle,
  Info,
  ShieldCheck,
  MapPin,
  RefreshCw,
  Navigation,
  ArrowRight,
  PlusCircle,
  Zap,
  Phone,
  Flame,
  FileText
} from 'lucide-react';
import MapView, { toLatLng } from '../components/MapView';
import StatusBadge from '../components/StatusBadge';
import { useApp } from '../context/AppContext';
import { emergencyApi, adminApi } from '../services/api';

export default function JourneyTracking() {
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    emergencies = [],
    ambulances = [],
    hospitals = [],
    stations = [],
    activeJourney,
    currentUser,
    refreshAllData,
    toggleRoadBlock
  } = useApp();

  const [backendIncident, setBackendIncident] = useState(null);
  const [loading, setLoading] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [actionSuccessMsg, setActionSuccessMsg] = useState('');

  // Active emergencies are those not yet completed or cancelled
  const activeEmergencies = emergencies.filter(
    e => e.journey_stage !== 'COMPLETED' && e.journey_stage !== 'CANCELLED'
  );
  const completedEmergencies = emergencies.filter(
    e => e.journey_stage === 'COMPLETED'
  );

  // Selected target incident
  const [selectedId, setSelectedId] = useState(id || null);

  useEffect(() => {
    if (id) {
      setSelectedId(id);
    } else if (activeJourney?.emergencyId) {
      setSelectedId(activeJourney.emergencyId);
    } else if (activeEmergencies.length > 0) {
      setSelectedId(activeEmergencies[0].id);
    } else if (emergencies.length > 0) {
      setSelectedId(emergencies[0].id);
    } else {
      setSelectedId(null);
    }
  }, [id, activeJourney?.emergencyId, activeEmergencies.length, emergencies.length]);

  const fetchLiveIncident = async () => {
    if (!selectedId) return;
    try {
      setLoading(true);
      const data = await emergencyApi.getById(selectedId);
      if (data) {
        setBackendIncident(data);
      }
    } catch (e) {
      console.warn('Could not fetch incident from backend, using context fallback', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveIncident();
    const interval = setInterval(fetchLiveIncident, 5000);
    return () => clearInterval(interval);
  }, [selectedId]);

  // Selected emergency object
  const emergency =
    (backendIncident && backendIncident.id === selectedId ? backendIncident : null) ||
    emergencies.find(e => e.id === selectedId) ||
    null;

  const assignedAmbId = emergency?.assigned_ambulance_id || emergency?.assignedAmbulanceId;
  const ambulance = ambulances.find(a => a.id === assignedAmbId) || null;

  const destHospId = emergency?.destination_hospital_id || emergency?.recommendedHospitalId;
  const hospital = hospitals.find(h => h.id === destHospId) || (hospitals.length > 0 ? hospitals[0] : null);

  const assignedStationId = emergency?.assigned_station_id || ambulance?.station_id;
  const station = stations.find(s => s.id === assignedStationId) || (stations.length > 0 ? stations[0] : null);

  // Accurate Journey Stages
  const stageVal = emergency?.journey_stage || '';
  const isStage1 = stageVal === 'STAGE_1_DISPATCH_TO_PATIENT' || stageVal === 'PENDING_DISPATCH';
  const isStage2 = stageVal === 'STAGE_2_PATIENT_TO_HOSPITAL';
  const isCompleted = stageVal === 'COMPLETED';

  // Active route
  const activeRoute = isStage2 ? emergency?.stage2_route : emergency?.stage1_route;
  const rawRouteCoords = activeRoute?.coordinates || [];
  const routePolyline = rawRouteCoords.map(toLatLng).filter(Boolean);

  // Markers
  const markers = [];

  // 1. Station Marker
  if (station && (station.coordinate || station.coords)) {
    const sLat = station.coordinate ? station.coordinate.lat : station.coords[0];
    const sLon = station.coordinate ? station.coordinate.lon : station.coords[1];
    markers.push({
      id: 'STATION_BASE',
      title: `Base Station: ${station.name}`,
      subtitle: `${station.address || 'Deployment Base'}`,
      coords: [sLat, sLon],
      type: 'station'
    });
  }

  // 2. Ambulance Marker
  if (ambulance) {
    let ambPos = [12.9352, 77.6145];
    if (isCompleted && hospital) {
      ambPos = [
        hospital.coordinate ? hospital.coordinate.lat : hospital.coords[0],
        hospital.coordinate ? hospital.coordinate.lon : hospital.coords[1]
      ];
    } else if (isStage2 && emergency?.pickup_coordinate) {
      ambPos = [emergency.pickup_coordinate.lat, emergency.pickup_coordinate.lon];
    } else if (ambulance.current_location) {
      ambPos = [ambulance.current_location.lat, ambulance.current_location.lon];
    } else if (ambulance.coords) {
      ambPos = ambulance.coords;
    }

    const ambDisplayStatus = isStage1
      ? 'DISPATCHED - EN ROUTE TO SCENE'
      : isStage2
      ? 'EN ROUTE TO DESTINATION HOSPITAL'
      : isCompleted
      ? 'COMPLETED - AVAILABLE'
      : ambulance.status || 'ASSIGNED';

    markers.push({
      id: 'AMB_ACTIVE',
      title: `Ambulance ${ambulance.vehicle_number || ambulance.vehicleNumber || ambulance.id}`,
      subtitle: `Status: ${ambDisplayStatus} • Type: ${ambulance.vehicle_type || ambulance.type || 'ALS'}`,
      coords: ambPos,
      type: 'ambulance'
    });
  }

  // 3. Patient Marker
  if (emergency && (emergency.pickup_coordinate || emergency.coords)) {
    const pLat = emergency.pickup_coordinate ? emergency.pickup_coordinate.lat : emergency.coords[0];
    const pLon = emergency.pickup_coordinate ? emergency.pickup_coordinate.lon : emergency.coords[1];
    markers.push({
      id: 'PATIENT_ACTIVE',
      title: `Patient: ${emergency.patient_name || emergency.patientName || 'Emergency Scene'}`,
      subtitle: `${emergency.pickup_address || emergency.locationName || 'Scene Coordinates'}`,
      coords: [pLat, pLon],
      type: 'patient'
    });
  }

  // 4. Hospital Marker
  if (hospital && (isStage2 || isCompleted || emergency?.hospital_recommendations?.length > 0)) {
    const hLat = hospital.coordinate ? hospital.coordinate.lat : hospital.coords?.[0];
    const hLon = hospital.coordinate ? hospital.coordinate.lon : hospital.coords?.[1];
    if (hLat && hLon) {
      markers.push({
        id: 'HOSP_ACTIVE',
        title: `Hospital: ${hospital.name}`,
        subtitle: `${hospital.available_icu_beds ?? hospital.availableIcuBeds ?? '--'} ICU / ${hospital.available_er_beds ?? hospital.availableEmergencyBeds ?? '--'} ER beds ready`,
        coords: [hLat, hLon],
        type: 'hospital'
      });
    }
  }

  // Advance stage action
  const handleAdvanceStage = async () => {
    if (!emergency) return;
    try {
      setAdvancing(true);
      const res = await adminApi.advanceEmergency(emergency.id);
      if (res.success) {
        setActionSuccessMsg(res.message);
        setTimeout(() => setActionSuccessMsg(''), 6000);
        await fetchLiveIncident();
        await refreshAllData();
      }
    } catch (e) {
      console.error('Failed to advance emergency stage', e);
      alert('Could not advance emergency status.');
    } finally {
      setAdvancing(false);
    }
  };

  // Launch Demo Dispatch action
  const handleLaunchDemoDispatch = async () => {
    try {
      setDemoLoading(true);
      const res = await adminApi.createDemoDispatch();
      if (res?.emergency) {
        setSelectedId(res.emergency.id);
        setActionSuccessMsg(`Live Demo Emergency ${res.emergency.id} created and dispatched!`);
        setTimeout(() => setActionSuccessMsg(''), 6000);
        await refreshAllData();
        await emergencyApi.getById(res.emergency.id).then(data => setBackendIncident(data));
      }
    } catch (e) {
      console.error('Failed to create demo dispatch', e);
      alert('Could not spawn demo dispatch. Ensure backend is running.');
    } finally {
      setDemoLoading(false);
    }
  };

  const isRerouted = activeRoute?.is_rerouted;
  const detourReason = activeRoute?.reroute_reason;

  // =========================================================================
  // SCENARIO A: NO ACTIVE OR COMPLETED EMERGENCIES (CLEAN COMMAND CENTER STANDBY)
  // =========================================================================
  if (!emergency) {
    const availableAmbsCount = ambulances.filter(
      a => (a.status || '').toUpperCase() === 'AVAILABLE'
    ).length;
    const totalAmbsCount = ambulances.length || 6;
    const totalStationsCount = stations.length || 3;
    const totalIcuBeds = hospitals.reduce((acc, h) => acc + (h.availableIcuBeds || h.available_icu_beds || 0), 0);
    const totalErBeds = hospitals.reduce((acc, h) => acc + (h.availableEmergencyBeds || h.available_er_beds || 0), 0);

    return (
      <div className="space-y-6 max-w-7xl mx-auto pb-12 font-sans">
        {/* Top Header */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2">
              <span className="p-1.5 rounded-lg bg-emerald-100 text-emerald-800">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
              </span>
              <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md">
                FLEET STANDBY READY
              </span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-1">
              Active Dispatches & Journey Tracking
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Live Bidirectional A* telemetry, paramedic routing, and hospital bed allocation.
            </p>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={refreshAllData}
              className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
              <span>Refresh Fleet</span>
            </button>
            <button
              onClick={() => navigate('/emergencies')}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition"
            >
              <PlusCircle className="w-4 h-4" />
              <span>New Emergency Call</span>
            </button>
          </div>
        </div>

        {/* Empty State Banner */}
        <div className="bg-white rounded-3xl p-10 border border-slate-200/80 shadow-xs text-center max-w-3xl mx-auto space-y-6">
          <div className="w-20 h-20 rounded-3xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto shadow-inner">
            <Ambulance className="w-10 h-10" />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-black uppercase tracking-wider px-3 py-1 bg-slate-100 text-slate-600 rounded-full">
              0 Active Dispatches in Progress
            </span>
            <h2 className="text-xl font-black text-slate-900">
              All Fleet Units are Stationed on Standby
            </h2>
            <p className="text-xs text-slate-500 max-w-lg mx-auto leading-relaxed">
              There are currently no ongoing emergency dispatches. All ambulance units are stationed at their base depots, fully equipped and ready for deployment.
            </p>
          </div>

          {/* Readiness Indicators */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left pt-2">
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Ready Fleet</span>
              <span className="text-lg font-black text-slate-900">{availableAmbsCount} / {totalAmbsCount}</span>
              <span className="text-[10px] text-emerald-600 font-bold block mt-0.5">Ambulances Standby</span>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Depot Hubs</span>
              <span className="text-lg font-black text-slate-900">{totalStationsCount}</span>
              <span className="text-[10px] text-blue-600 font-bold block mt-0.5">Stations Online</span>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">ICU Beds</span>
              <span className="text-lg font-black text-slate-900">{totalIcuBeds}</span>
              <span className="text-[10px] text-purple-600 font-bold block mt-0.5">Available Now</span>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">ER Trauma Beds</span>
              <span className="text-lg font-black text-slate-900">{totalErBeds}</span>
              <span className="text-[10px] text-teal-600 font-bold block mt-0.5">Ready for Intake</span>
            </div>
          </div>

          {/* Direct CTA */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4 border-t border-slate-100">
            <button
              onClick={handleLaunchDemoDispatch}
              disabled={demoLoading}
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-[#102A43] hover:bg-slate-800 text-white font-extrabold text-xs shadow-md transition flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <Zap className={`w-4 h-4 text-amber-400 ${demoLoading ? 'animate-bounce' : ''}`} />
              <span>{demoLoading ? 'Spawning Demo Mission...' : '⚡ Launch Live Demo Emergency Dispatch'}</span>
            </button>
            <button
              onClick={() => navigate('/emergencies')}
              className="w-full sm:w-auto px-6 py-3 rounded-2xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-extrabold text-xs transition flex items-center justify-center space-x-2"
            >
              <PlusCircle className="w-4 h-4 text-blue-600" />
              <span>Submit Custom Emergency Request</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SCENARIO B: ACTIVE OR COMPLETED EMERGENCY SELECTED (FULL 2-STAGE JOURNEY)
  // =========================================================================
  const patientDisplayName = emergency.patient_name || emergency.patientName || 'Emergency Patient';
  const categoryName = emergency.category || emergency.emergencyType || 'GENERAL';
  const severityName = emergency.severity || emergency.priority || 'CRITICAL';
  const ambNumber = ambulance?.vehicle_number || ambulance?.vehicleNumber || emergency.assigned_ambulance_id || 'EMERG-01';
  const ambType = ambulance?.vehicle_type || ambulance?.type || 'ALS';

  // Accurate Ambulance Operational Status
  const operationalAmbulanceStatus = isStage1
    ? 'DISPATCHED (EN ROUTE)'
    : isStage2
    ? 'TRANSFERRING PATIENT'
    : isCompleted
    ? 'AVAILABLE (STANDBY)'
    : ambulance?.status || 'DISPATCHED';

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 font-sans">
      {/* Top Header */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className={`p-1.5 rounded-lg ${isCompleted ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'}`}>
              <Radio className={`w-5 h-5 ${!isCompleted ? 'animate-pulse text-blue-600' : 'text-emerald-600'}`} />
            </span>
            <span className={`text-[11px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md ${
              isCompleted ? 'bg-emerald-50 text-emerald-800' : 'bg-blue-50 text-blue-800'
            }`}>
              {isCompleted ? 'JOURNEY COMPLETED' : 'LIVE MISSION TELEMETRY'}
            </span>
            <span className="text-xs font-mono font-bold text-slate-400">
              ID: {emergency.id}
            </span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight mt-1">
            Emergency Tracking: {patientDisplayName}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time GPS telemetry, dynamic Bidirectional A* routing, and multi-criteria hospital matching.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Dispatcher Stage Progression Button */}
          {!isCompleted && currentUser?.role === 'ADMIN' && (
            <button
              onClick={handleAdvanceStage}
              disabled={advancing}
              className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl font-bold text-xs shadow-md transition disabled:opacity-50 ${
                isStage1
                  ? 'bg-blue-600 hover:bg-blue-700 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              <ArrowRight className={`w-4 h-4 ${advancing ? 'animate-spin' : ''}`} />
              <span>
                {advancing
                  ? 'Updating Stage...'
                  : isStage1
                  ? 'Paramedic Arrived: Confirm Pickup ➔ Hospital Transfer'
                  : 'Hospital Arrival: Mark Patient Admitted (Complete)'}
              </span>
            </button>
          )}

          <button
            onClick={() => { fetchLiveIncident(); refreshAllData(); }}
            className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            <span>Sync Live</span>
          </button>
          <button
            onClick={() => navigate('/dashboard')}
            className="px-4 py-2 rounded-xl bg-[#102A43] hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition"
          >
            Command Center
          </button>
        </div>
      </div>

      {/* Active Calls Switcher Bar (If multiple active calls exist) */}
      {activeEmergencies.length > 1 && (
        <div className="bg-slate-100/90 rounded-2xl p-2.5 flex items-center space-x-2 overflow-x-auto border border-slate-200/80">
          <span className="text-[11px] font-black uppercase text-slate-500 px-2 shrink-0">
            Active Calls ({activeEmergencies.length}):
          </span>
          {activeEmergencies.map((ae) => {
            const isCurr = ae.id === emergency.id;
            return (
              <button
                key={ae.id}
                onClick={() => { setSelectedId(ae.id); navigate(`/journey-tracking/${ae.id}`); }}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 ${
                  isCurr
                    ? 'bg-white text-blue-700 shadow-sm border border-blue-200'
                    : 'bg-white/60 hover:bg-white text-slate-600'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${ae.journey_stage === 'STAGE_2_PATIENT_TO_HOSPITAL' ? 'bg-purple-500' : 'bg-blue-500 animate-pulse'}`} />
                <span className="font-mono">{ae.id}</span>
                <span>•</span>
                <span className="truncate max-w-[120px]">{ae.patient_name || ae.category}</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-slate-100 rounded text-slate-500">
                  {ae.journey_stage === 'STAGE_2_PATIENT_TO_HOSPITAL' ? 'Stage 2' : 'Stage 1'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Action Success Toast */}
      {actionSuccessMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl flex items-center space-x-3 text-emerald-900 text-xs shadow-xs">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-bold">{actionSuccessMsg}</span>
        </div>
      )}

      {/* Dynamic Detour / Reroute Notification Banner */}
      {isRerouted && (
        <div className="p-4 bg-amber-500/15 border-2 border-amber-500 rounded-3xl flex items-start space-x-3 text-amber-950 shadow-md">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs">
            <span className="font-extrabold uppercase tracking-wider text-[11px] text-amber-900 block">
              Dynamic Detour Triggered (Bidirectional A* Recalculation)
            </span>
            <p className="font-medium text-amber-900 mt-0.5">
              {detourReason || 'Obstacle detected on planned trajectory. Recalculated bypass automatically.'}
            </p>
          </div>
        </div>
      )}

      {/* Two-Stage Journey Visual Progress Indicator */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Lifecycle Stage Progression
          </span>
          <span className={`text-xs font-extrabold px-3 py-1 rounded-full border ${
            isCompleted
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-blue-50 text-blue-700 border-blue-200'
          }`}>
            {emergency.journey_stage || 'STAGE_1_DISPATCH_TO_PATIENT'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Stage 1 Block */}
          <div className={`p-4 rounded-2xl border transition ${
            isStage1
              ? 'bg-blue-50/80 border-blue-400 ring-2 ring-blue-500/20'
              : 'bg-emerald-50/50 border-emerald-200 opacity-90'
          }`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-black uppercase text-blue-900 flex items-center space-x-1.5">
                <Ambulance className="w-4 h-4 text-blue-600" />
                <span>Stage 1: Station ➔ Emergency Scene</span>
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                isStage1 ? 'bg-blue-600 text-white' : 'bg-emerald-600 text-white'
              }`}>
                {isStage1 ? 'ACTIVE STAGE' : 'PICKUP REACHED'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Dispatched ALS unit navigates to patient coordinates with optimal ERT.
            </p>
            {emergency.stage1_route && (
              <div className="mt-2 text-[11px] font-semibold text-slate-700 flex space-x-3">
                <span>Dist: {emergency.stage1_route.total_distance_km} km</span>
                <span>•</span>
                <span>ETA: {emergency.stage1_route.total_duration_minutes} min</span>
                {station && <span>• Base: {station.name}</span>}
              </div>
            )}
          </div>

          {/* Stage 2 Block */}
          <div className={`p-4 rounded-2xl border transition ${
            isStage2
              ? 'bg-blue-50/80 border-blue-400 ring-2 ring-blue-500/20'
              : isCompleted
              ? 'bg-emerald-50/50 border-emerald-200'
              : 'bg-slate-50 border-slate-200 opacity-60'
          }`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-black uppercase text-slate-800 flex items-center space-x-1.5">
                <Building2 className="w-4 h-4 text-emerald-600" />
                <span>Stage 2: Patient ➔ Destination Hospital</span>
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                isStage2
                  ? 'bg-blue-600 text-white'
                  : isCompleted
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 text-slate-600'
              }`}>
                {isStage2 ? 'ACTIVE STAGE' : isCompleted ? 'ADMITTED' : 'PENDING PICKUP'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Evaluates specialty matching, ICU bed availability, and transit time.
            </p>
            {emergency.stage2_route ? (
              <div className="mt-2 text-[11px] font-semibold text-slate-700 flex space-x-3">
                <span>Hospital: {hospital?.name || emergency.destination_hospital_id}</span>
                <span>•</span>
                <span>ETA: {emergency.stage2_route.total_duration_minutes} min</span>
              </div>
            ) : (
              <p className="mt-2 text-[11px] text-slate-400 italic">
                Hospital recommendation and Stage 2 route activate upon paramedic pickup confirmation.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Main Map & Live Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Map */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
              <Compass className="w-4 h-4 text-blue-600" />
              <span>
                {isStage2
                  ? 'Stage 2 Navigation (Patient ➔ Hospital)'
                  : isCompleted
                  ? 'Mission Complete: Hospital Delivery Finalized'
                  : 'Stage 1 Navigation (Depot ➔ Patient)'}
              </span>
            </h3>
            <span className="text-xs font-bold text-blue-600">
              Live Route Navigation
            </span>
          </div>

          <MapView
            markers={markers}
            routeCoords={routePolyline}
            height="440px"
          />

          <div className="grid grid-cols-3 gap-3 text-center text-xs">
            <div className="p-2.5 bg-slate-50 rounded-xl">
              <span className="text-slate-400 text-[10px] uppercase font-bold block">Road Nodes</span>
              <span className="font-extrabold text-slate-800 text-xs truncate block" title={activeRoute?.path_nodes?.join(' ➔ ')}>
                {activeRoute?.path_nodes ? activeRoute.path_nodes.join(' ➔ ') : 'Pending Route...'}
              </span>
            </div>
            <div className="p-2.5 bg-blue-50 rounded-xl">
              <span className="text-blue-700 text-[10px] uppercase font-bold block">Distance</span>
              <span className="font-extrabold text-blue-900 text-sm">
                {activeRoute?.total_distance_km ? `${activeRoute.total_distance_km} km` : '--'}
              </span>
            </div>
            <div className="p-2.5 bg-emerald-50 rounded-xl">
              <span className="text-emerald-700 text-[10px] uppercase font-bold block">Estimated Time</span>
              <span className="font-extrabold text-emerald-900 text-sm">
                {activeRoute?.total_duration_minutes ? `${activeRoute.total_duration_minutes} mins` : '--'}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Telemetry & Recommendations */}
        <div className="lg:col-span-5 space-y-6">
          {/* Mission Details Card */}
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
            <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider pb-2 border-b border-slate-100 flex items-center justify-between">
              <span>Incident Overview</span>
              <div className="flex items-center space-x-1.5">
                <span className="text-[10px] font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                  {severityName}
                </span>
                <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  {categoryName}
                </span>
              </div>
            </h3>

            <div className="space-y-3 text-xs">
              {/* Patient Info */}
              <div className="p-3 bg-slate-50 rounded-2xl space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 text-[10px] uppercase font-bold">Patient</span>
                  {emergency.caller_phone && (
                    <span className="text-slate-500 text-[10px] flex items-center space-x-1">
                      <Phone className="w-3 h-3 text-slate-400" />
                      <span>{emergency.caller_phone}</span>
                    </span>
                  )}
                </div>
                <p className="font-bold text-slate-800 text-sm">
                  {patientDisplayName} {emergency.patient_age ? `(${emergency.patient_age} yrs)` : ''}
                </p>
                <p className="text-slate-600 text-[11px]">
                  {emergency.description || 'Emergency incident recorded.'}
                </p>
                <p className="text-slate-700 font-medium text-[11px] pt-1 flex items-start space-x-1.5">
                  <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                  <span className="font-semibold">{emergency.pickup_address || emergency.locationName || 'Scene Location'}</span>
                </p>
              </div>

              {/* Assigned Ambulance Info */}
              <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-blue-600 text-[10px] uppercase font-bold block">Assigned Unit</span>
                  <p className="font-bold text-blue-950 text-sm">
                    {ambNumber}
                  </p>
                  <p className="text-blue-700 text-[11px]">
                    Type: {ambType} • {ambulance?.equipment?.slice(0, 2).join(', ') || 'Equipped for ' + categoryName}
                  </p>
                </div>
                <span className={`px-2.5 py-1 font-bold text-[11px] rounded-xl shadow-xs ${
                  isStage1
                    ? 'bg-blue-600 text-white'
                    : isStage2
                    ? 'bg-purple-600 text-white'
                    : 'bg-emerald-600 text-white'
                }`}>
                  {operationalAmbulanceStatus}
                </span>
              </div>
            </div>

            {/* Live Operational Status */}
            <div className="pt-2 border-t border-slate-100">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Mission Status Telemetry
                </span>
                <div className="flex items-center space-x-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${isCompleted ? 'bg-emerald-500' : 'bg-blue-500 animate-pulse'}`} />
                  <span className="font-extrabold text-slate-800 text-xs">
                    {emergency.journey_stage || 'DISPATCH_IN_PROGRESS'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {isCompleted
                    ? 'Patient safely delivered and admitted to destination hospital. Mission concluded successfully.'
                    : isStage2
                    ? `Stage 2 transit active. Patient being transported to ${hospital?.name || 'hospital'} emergency department.`
                    : `Stage 1 dispatch active. Paramedic unit ${ambNumber} en route to ${emergency.pickup_address || 'patient scene'}.`}
                </p>
              </div>
            </div>
          </div>

          {/* Hospital Recommendation Breakdown */}
          {emergency.hospital_recommendations && emergency.hospital_recommendations.length > 0 && (
            <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-3">
              <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider flex items-center justify-between pb-2 border-b border-slate-100">
                <span>Hospital Recommendation Engine</span>
                <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">
                  Multi-Criteria Decision
                </span>
              </h4>

              <div className="space-y-2.5">
                {emergency.hospital_recommendations.slice(0, 3).map((rec, idx) => {
                  const isTop = idx === 0;
                  return (
                    <div
                      key={rec.hospital?.id || idx}
                      className={`p-3 rounded-2xl border text-xs transition ${
                        isTop
                          ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-500/20'
                          : 'bg-slate-50 border-slate-200 opacity-80'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-slate-900">
                          {idx + 1}. {rec.hospital?.name}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          isTop ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                        }`}>
                          Score: {Math.round(rec.composite_score || 0)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-snug">
                        {rec.reason || rec.recommendation_reason}
                      </p>
                      <div className="mt-1.5 flex items-center space-x-3 text-[10px] font-semibold text-slate-500">
                        <span>ETA: {rec.eta_minutes ?? rec.transit_eta_minutes ?? '--'} mins</span>
                        <span>•</span>
                        <span>ICU: {rec.hospital?.available_icu_beds} beds</span>
                        <span>•</span>
                        <span>ER: {rec.hospital?.available_er_beds} beds</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
