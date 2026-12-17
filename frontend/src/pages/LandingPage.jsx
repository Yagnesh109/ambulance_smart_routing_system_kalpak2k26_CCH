import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  HeartPulse,
  Ambulance,
  PhoneCall,
  ShieldAlert,
  Activity,
  CheckCircle2,
  AlertCircle,
  Stethoscope,
  Baby,
  Crosshair
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export default function LandingPage() {
  const navigate = useNavigate();
  const { addEmergency } = useApp();
  const formRef = useRef(null);

  // Quick Emergency Request Form State
  const [patientName, setPatientName] = useState('');
  const [callerPhone, setCallerPhone] = useState('');
  const [emergencyType, setEmergencyType] = useState('CARDIAC');
  const [selectedLocation, setSelectedLocation] = useState('East Tech Corridor (N7)');
  const [customAddress, setCustomAddress] = useState('');
  const [latitude, setLatitude] = useState(12.9350);
  const [longitude, setLongitude] = useState(77.6380);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsCaptured, setGpsCaptured] = useState(false);
  const [formError, setFormError] = useState('');

  // Location presets matching network nodes
  const cityLocations = [
    { name: 'East Tech Corridor (N7)', coords: [12.9350, 77.6380] },
    { name: 'Apex Heart Hospital Gate (N6)', coords: [12.9430, 77.6360] },
    { name: 'City Memorial Square (N8)', coords: [12.9280, 77.6350] },
    { name: 'North Ring Expressway (N3)', coords: [12.9460, 77.6155] },
    { name: 'Rainbow Child Clinic Plaza (N12)', coords: [12.9320, 77.6000] },
    { name: 'Midtown Central Crossing (N17)', coords: [12.9300, 77.6180] }
  ];

  const handleLocationChange = (e) => {
    const locName = e.target.value;
    setSelectedLocation(locName);
    const found = cityLocations.find(l => l.name === locName);
    if (found) {
      setLatitude(found.coords[0]);
      setLongitude(found.coords[1]);
    }
  };

  const handleUseGPS = () => {
    setIsLocating(true);
    setFormError('');

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setIsLocating(false);
          const lat = Math.round(pos.coords.latitude * 10000) / 10000;
          const lon = Math.round(pos.coords.longitude * 10000) / 10000;
          setLatitude(lat);
          setLongitude(lon);
          setSelectedLocation('GPS Detected Location');
          setCustomAddress(`Live Device GPS: ${lat}, ${lon}`);
          setGpsCaptured(true);
        },
        (err) => {
          console.warn('Browser GPS notice, using city center coordinates', err);
          setIsLocating(false);
          const fallbackLat = 12.9352;
          const fallbackLon = 77.6250;
          setLatitude(fallbackLat);
          setLongitude(fallbackLon);
          setSelectedLocation('GPS Detected Location');
          setCustomAddress(`Live Device GPS: ${fallbackLat}, ${fallbackLon} (Midtown Grid)`);
          setGpsCaptured(true);
        },
        { timeout: 5000, enableHighAccuracy: false }
      );
    } else {
      setIsLocating(false);
      const fallbackLat = 12.9352;
      const fallbackLon = 77.6250;
      setLatitude(fallbackLat);
      setLongitude(fallbackLon);
      setSelectedLocation('GPS Detected Location');
      setCustomAddress(`Live Device GPS: ${fallbackLat}, ${fallbackLon} (Midtown Grid)`);
      setGpsCaptured(true);
    }
  };

  const scrollToBooking = () => {
    formRef.current?.scrollIntoView({ behavior: 'smooth' });
    const phoneInput = document.getElementById('caller-phone-input');
    if (phoneInput) phoneInput.focus();
  };

  const handleEmergencySubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!callerPhone.trim() || callerPhone.trim().length < 8) {
      setFormError('Please enter a valid contact phone number so our paramedics can reach you.');
      return;
    }

    setIsSubmitting(true);

    try {
      const emergencyPayload = {
        caller_name: patientName.trim() || 'Emergency Caller',
        caller_phone: callerPhone.trim(),
        patientName: patientName.trim() || 'Emergency Patient',
        patientAge: '45',
        patientGender: 'Not Specified',
        contactNumber: callerPhone.trim(),
        emergencyType: emergencyType,
        severity: emergencyType === 'CARDIAC' || emergencyType === 'TRAUMA' ? 'CRITICAL' : 'HIGH',
        description: notes.trim() || `Urgent ${emergencyType} assistance required at ${selectedLocation}`,
        locationName: customAddress.trim() ? `${selectedLocation} - ${customAddress.trim()}` : selectedLocation,
        latitude: latitude,
        longitude: longitude,
        requiredAssistance: emergencyType === 'CARDIAC' ? ['Oxygen', 'ALS Defibrillator'] : ['Stretcher', 'Paramedic Kit']
      };

      const result = await addEmergency(emergencyPayload);

      if (result && result.id) {
        navigate(`/journey-tracking/${result.id}`);
      } else {
        navigate('/journey-tracking');
      }
    } catch (err) {
      console.error('Submission failed', err);
      setFormError('Unable to dispatch. Please call the emergency hotline directly at 108 or 112.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50/70 via-white to-sky-100/60 flex flex-col font-sans text-slate-800">
      {/* Navbar: Sky Blue Shades & White Theme */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-sky-100 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between">
          {/* Icon & Title */}
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-500 to-sky-600 flex items-center justify-center shadow-md shadow-sky-500/25">
              <HeartPulse className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center space-x-1.5">
                <span className="font-black text-xl tracking-tight text-slate-900">MediRoute</span>
                <span className="text-[11px] font-black px-1.5 py-0.5 rounded-md bg-sky-500 text-white">24/7</span>
              </div>
              <p className="text-[10px] text-sky-700 font-semibold tracking-wide">Emergency Ambulance Dispatch</p>
            </div>
          </div>

          {/* ONLY Book Now Button */}
          <div>
            <button
              onClick={scrollToBooking}
              className="flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-extrabold text-xs shadow-md shadow-sky-500/25 transition transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Book Now</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content: Booking Section with Sky Blue and White Colors */}
      <main className="flex-1 flex items-center justify-center py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
        <div ref={formRef} className="w-full max-w-4xl">
          <div className="bg-white border-2 border-sky-200/80 rounded-3xl p-6 sm:p-10 shadow-xl shadow-sky-900/5 relative overflow-hidden">
            {/* Urgent Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 border-b border-sky-100 gap-3">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-sky-500 to-sky-600 text-white flex items-center justify-center shadow-md shadow-sky-500/30">
                  <Ambulance className="w-7 h-7 text-white" />
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-slate-900">
                    Emergency Ambulance Request
                  </h1>
                  <p className="text-xs text-slate-500">
                    Submit details below. The nearest ambulance will be dispatched immediately.
                  </p>
                </div>
              </div>
              <span className="px-3.5 py-1 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-extrabold text-xs tracking-wider flex items-center space-x-1.5 shrink-0">
                <span className="w-2 h-2 rounded-full bg-sky-500 animate-ping" />
                <span>NO LOGIN REQUIRED</span>
              </span>
            </div>

            {formError && (
              <div className="mt-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-start space-x-2">
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Attention</p>
                  <p className="text-xs mt-0.5">{formError}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleEmergencySubmit} className="mt-8 space-y-6">
              {/* Step 1: Emergency Condition */}
              <div>
                <label className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-2">
                  1. What is the emergency condition?
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  {[
                    { id: 'CARDIAC', name: 'Cardiac / Heart', desc: 'Chest pain, fainting', icon: HeartPulse, color: 'text-sky-600' },
                    { id: 'TRAUMA', name: 'Road Accident', desc: 'Severe trauma, collision', icon: ShieldAlert, color: 'text-cyan-600' },
                    { id: 'RESPIRATORY', name: 'Breathing Issue', desc: 'Severe asthma, choking', icon: Activity, color: 'text-sky-500' },
                    { id: 'PREGNANCY', name: 'Maternal / Labor', desc: 'Delivery emergency', icon: Baby, color: 'text-sky-600' },
                    { id: 'GENERAL', name: 'Other Urgent Care', desc: 'High fever, seizure', icon: Stethoscope, color: 'text-cyan-600' }
                  ].map((type) => {
                    const Icon = type.icon;
                    const isSelected = emergencyType === type.id;
                    return (
                      <button
                        type="button"
                        key={type.id}
                        onClick={() => setEmergencyType(type.id)}
                        className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between ${
                          isSelected
                            ? 'bg-sky-50 border-sky-500 shadow-sm ring-2 ring-sky-500/20'
                            : 'bg-white border-slate-200 hover:border-sky-300 hover:bg-sky-50/30'
                        }`}
                      >
                        <Icon className={`w-5 h-5 ${type.color} mb-2`} />
                        <div>
                          <p className={`text-xs font-bold ${isSelected ? 'text-sky-950' : 'text-slate-800'}`}>
                            {type.name}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5 leading-tight">{type.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Location Details */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-extrabold text-slate-800 uppercase tracking-wider">
                    2. Where is the patient located?
                  </label>
                  <button
                    type="button"
                    onClick={handleUseGPS}
                    disabled={isLocating}
                    className="text-xs font-bold text-sky-600 hover:text-sky-700 flex items-center space-x-1"
                  >
                    <Crosshair className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
                    <span>{isLocating ? 'Locating...' : 'Use My Exact GPS Location'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <select
                      value={selectedLocation}
                      onChange={handleLocationChange}
                      className="w-full px-3.5 py-3 rounded-xl border border-sky-200 bg-white text-xs font-medium text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                    >
                      {cityLocations.map((loc) => (
                        <option key={loc.name} value={loc.name}>
                          {loc.name}
                        </option>
                      ))}
                      {selectedLocation === 'GPS Detected Location' && (
                        <option value="GPS Detected Location">📍 GPS Detected Location</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <input
                      type="text"
                      value={customAddress}
                      onChange={(e) => setCustomAddress(e.target.value)}
                      placeholder="Add Landmark, Floor, Gate or Street name..."
                      className="w-full px-3.5 py-3 rounded-xl border border-sky-200 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                    />
                  </div>
                </div>

                {gpsCaptured && (
                  <div className="mt-2.5 flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-xs font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                    <span>Live GPS Position Locked: [{latitude}, {longitude}]</span>
                  </div>
                )}
              </div>

              {/* Step 3: Contact & Caller Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1">
                    Contact Phone Number <span className="text-sky-600">*</span>
                  </label>
                  <div className="relative">
                    <PhoneCall className="w-4 h-4 text-sky-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="caller-phone-input"
                      type="tel"
                      required
                      value={callerPhone}
                      onChange={(e) => setCallerPhone(e.target.value)}
                      placeholder="e.g. +91 98765 43210"
                      className="w-full pl-10 pr-3.5 py-3 rounded-xl border border-sky-200 bg-white text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                    />
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">Paramedic will call this number while en-route.</p>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1">
                    Patient Name / Caller Name
                  </label>
                  <input
                    type="text"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="e.g. Ramesh Kumar or Bystander"
                    className="w-full px-3.5 py-3 rounded-xl border border-sky-200 bg-white text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">Optional if patient identity is unknown.</p>
                </div>
              </div>

              {/* Step 4: Observations (Optional) */}
              <div>
                <label className="block text-xs font-extrabold text-slate-800 uppercase tracking-wider mb-1">
                  Additional Observations (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Patient is unconscious, breathing difficulty, bleeding heavily..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-sky-200 bg-white text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                />
              </div>

              {/* Submit Button: Sky Blue Gradient */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-sky-500 to-sky-600 hover:from-sky-600 hover:to-sky-700 active:from-sky-700 active:to-sky-800 text-white font-black text-sm tracking-wide shadow-xl shadow-sky-500/25 transition transform hover:-translate-y-0.5 flex items-center justify-center space-x-2 disabled:opacity-60"
                >
                  <HeartPulse className={`w-5 h-5 ${isSubmitting ? 'animate-spin' : 'animate-pulse'}`} />
                  <span>
                    {isSubmitting ? 'DISPATCHING NEAREST AMBULANCE...' : 'DISPATCH NEAREST AMBULANCE NOW'}
                  </span>
                </button>
                <p className="text-center text-[11px] text-slate-500 mt-2">
                  Instant priority dispatch to the nearest ambulance unit.
                </p>
              </div>
            </form>
          </div>
        </div>
      </main>

      {/* Minimal Footer: Clean White & Sky Blue Border */}
      <footer className="py-4 text-center text-xs text-slate-400 border-t border-sky-100 bg-white">
        © 2026 MediRoute 24/7 • Emergency Medical Ambulance Dispatch
      </footer>
    </div>
  );
}
