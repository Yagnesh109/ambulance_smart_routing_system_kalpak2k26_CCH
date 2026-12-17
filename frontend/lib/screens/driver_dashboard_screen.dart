import 'dart:async';
import 'package:flutter/material.dart';
import '../services/api_service.dart';
import '../services/native_service.dart';
import 'driver_login_screen.dart';
import 'driver_mission_detail_screen.dart';

class DriverDashboardScreen extends StatefulWidget {
  const DriverDashboardScreen({super.key});

  @override
  State<DriverDashboardScreen> createState() => _DriverDashboardScreenState();
}

class _DriverDashboardScreenState extends State<DriverDashboardScreen> {
  Map<String, dynamic>? _session;
  Map<String, dynamic>? _dispatchData;
  String? _lastEmergencyId;
  bool _isLoading = true;
  bool _hasLocationPermission = false;
  bool _isBuzzerActive = false;
  Timer? _pollingTimer;

  @override
  void initState() {
    super.initState();
    _loadInitialData();
    _checkAndRequestLocation();
    // Auto-poll mission dispatch every 3.5 seconds for instant real-time sync with patient requests
    _pollingTimer = Timer.periodic(const Duration(milliseconds: 3500), (_) => _fetchMission(silent: true));
  }

  @override
  void dispose() {
    _pollingTimer?.cancel();
    NativeService.stopBuzzer();
    super.dispose();
  }

  Future<void> _checkAndRequestLocation() async {
    final granted = await NativeService.checkLocationPermission();
    if (!granted) {
      final req = await NativeService.requestLocationPermission();
      if (mounted) setState(() => _hasLocationPermission = req);
    } else {
      if (mounted) setState(() => _hasLocationPermission = true);
    }
  }

  Future<void> _loadInitialData() async {
    final sess = await ApiService.getSession();
    if (mounted) {
      setState(() {
        _session = sess;
      });
    }
    await _fetchMission();
  }

  Future<void> _fetchMission({bool silent = false}) async {
    if (!silent) {
      setState(() => _isLoading = true);
    }
    final res = await ApiService.getMyDispatch();
    if (mounted) {
      if (res['success'] == true) {
        final activeEmg = res['data']?['active_emergency'];
        final currentId = activeEmg?['id'] as String?;

        // Detect newly assigned emergency: trigger buzzer sound & alert!
        if (currentId != null && currentId != _lastEmergencyId) {
          _triggerEmergencyAlarm(activeEmg);
        }

        setState(() {
          _isLoading = false;
          _dispatchData = res['data'];
          _lastEmergencyId = currentId;
        });
      } else {
        setState(() => _isLoading = false);
      }
    }
  }

  void _triggerEmergencyAlarm(Map<String, dynamic> activeEmg) {
    setState(() {
      _isBuzzerActive = true;
    });

    // Play loud emergency siren buzzer sound and vibration
    NativeService.playBuzzer();

    // Show high-priority banner with patient info and mute option
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Row(
          children: [
            const Icon(Icons.emergency, color: Colors.white, size: 30),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    '🚨 EMERGENCY INTAKE DISPATCHED!',
                    style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: Colors.white),
                  ),
                  Text(
                    'Patient: ${activeEmg['patient_name']} • Tap card to open map',
                    style: const TextStyle(fontSize: 12, color: Colors.white70),
                  ),
                ],
              ),
            ),
            TextButton(
              style: TextButton.styleFrom(backgroundColor: Colors.white24),
              onPressed: _silenceBuzzer,
              child: const Text('MUTE', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
            ),
          ],
        ),
        backgroundColor: Colors.red.shade700,
        duration: const Duration(seconds: 12),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    );
  }

  void _silenceBuzzer() {
    NativeService.stopBuzzer();
    if (mounted) {
      setState(() => _isBuzzerActive = false);
    }
  }

  void _testBuzzerSound() {
    NativeService.playBuzzer();
    setState(() => _isBuzzerActive = true);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: const Row(
          children: [
            Icon(Icons.volume_up, color: Colors.white),
            SizedBox(width: 10),
            Text('🔊 Testing Ambulance Siren Buzzer & Vibration...'),
          ],
        ),
        backgroundColor: Colors.amber.shade800,
        duration: const Duration(seconds: 4),
        action: SnackBarAction(
          label: 'STOP',
          textColor: Colors.white,
          onPressed: _silenceBuzzer,
        ),
      ),
    );
    Future.delayed(const Duration(seconds: 4), () {
      if (mounted) _silenceBuzzer();
    });
  }

  Future<void> _handleLogout() async {
    _silenceBuzzer();
    await ApiService.logout();
    if (mounted) {
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const DriverLoginScreen()),
      );
    }
  }

  Future<void> _openMissionDetail(Map<String, dynamic> emergency, Map<String, dynamic>? ambulance) async {
    _silenceBuzzer();
    final result = await Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => DriverMissionDetailScreen(
          emergency: emergency,
          ambulance: ambulance,
        ),
      ),
    );
    if (result == true || mounted) {
      _fetchMission();
    }
  }

  @override
  Widget build(BuildContext context) {
    final ambulance = _dispatchData?['ambulance'];
    final emergency = _dispatchData?['active_emergency'];
    final stage = emergency?['journey_stage'] ?? 'STANDBY';

    return Scaffold(
      backgroundColor: const Color(0xFF0F172A),
      appBar: AppBar(
        backgroundColor: const Color(0xFF1E293B),
        elevation: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    color: Colors.red.shade600,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    ambulance?['vehicle_type'] ?? 'ALS',
                    style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: Colors.white),
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  ambulance?['vehicle_number'] ?? 'EMERG-01',
                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: Colors.white),
                ),
              ],
            ),
            const Text(
              'Driver: Rajesh Kumar (Pilot)',
              style: TextStyle(fontSize: 11, color: Colors.blueGrey),
            ),
          ],
        ),
        actions: [
          IconButton(
            icon: Icon(
              _isBuzzerActive ? Icons.volume_off : Icons.notifications_active_outlined,
              color: _isBuzzerActive ? Colors.redAccent : Colors.amberAccent,
            ),
            tooltip: _isBuzzerActive ? 'Stop Buzzer' : 'Test Siren Buzzer',
            onPressed: _isBuzzerActive ? _silenceBuzzer : _testBuzzerSound,
          ),
          IconButton(
            icon: const Icon(Icons.refresh, color: Colors.blueAccent),
            tooltip: 'Sync Dispatch',
            onPressed: () => _fetchMission(),
          ),
          IconButton(
            icon: const Icon(Icons.logout, color: Colors.white70),
            tooltip: 'Sign Out',
            onPressed: _handleLogout,
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator(color: Colors.redAccent))
          : RefreshIndicator(
              onRefresh: () => _fetchMission(),
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Location Permission Banner if not yet granted
                    if (!_hasLocationPermission) ...[
                      _buildLocationPermissionBanner(),
                      const SizedBox(height: 14),
                    ],

                    // Top Mission Status Banner
                    _buildMissionBanner(stage, emergency),
                    const SizedBox(height: 16),

                    if (emergency == null)
                      _buildStandbyCard()
                    else
                      // The Arrived Request Card (Tap to open Detail Page with Map & Stage Buttons)
                      _buildRequestCard(emergency, ambulance),
                  ],
                ),
              ),
            ),
    );
  }

  Widget _buildLocationPermissionBanner() {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.blue.shade900.withOpacity(0.5),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: Colors.blue.shade600),
      ),
      child: Row(
        children: [
          const Icon(Icons.location_on, color: Colors.lightBlueAccent, size: 28),
          const SizedBox(width: 12),
          const Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'GPS Location Access Required',
                  style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 13),
                ),
                Text(
                  'Allow device telemetry for live fastest-route dispatch',
                  style: TextStyle(color: Colors.white70, fontSize: 11),
                ),
              ],
            ),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: Colors.blueAccent,
              foregroundColor: Colors.white,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
            ),
            onPressed: _checkAndRequestLocation,
            child: const Text('ALLOW', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 11)),
          ),
        ],
      ),
    );
  }

  Widget _buildMissionBanner(String stage, Map<String, dynamic>? emergency) {
    Color bannerColor = Colors.blue.shade900;
    String label = 'AMBULANCE ON STANDBY';
    IconData icon = Icons.check_circle_outline;

    if (emergency != null) {
      bannerColor = Colors.red.shade900;
      label = 'EMERGENCY INTAKE ASSIGNED';
      icon = Icons.emergency;
    }

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: bannerColor,
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        children: [
          Icon(icon, color: Colors.white, size: 24),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 13),
                ),
                Text(
                  emergency != null ? 'Incident #${emergency['id']} • Click card to open map' : 'Monitoring live intake queue',
                  style: const TextStyle(color: Colors.white70, fontSize: 11),
                ),
              ],
            ),
          ),
          if (_isBuzzerActive)
            IconButton(
              icon: const Icon(Icons.volume_off, color: Colors.white),
              onPressed: _silenceBuzzer,
              tooltip: 'Silence Buzzer',
            ),
        ],
      ),
    );
  }

  Widget _buildStandbyCard() {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(28),
      decoration: BoxDecoration(
        color: const Color(0xFF1E293B),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: Colors.blueGrey.shade800),
      ),
      child: Column(
        children: [
          const Icon(Icons.radar, size: 56, color: Colors.blueAccent),
          const SizedBox(height: 16),
          const Text(
            'Ambulance Unit On Standby',
            style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.bold),
          ),
          const SizedBox(height: 8),
          const Text(
            'Unit EMERG-01 is stationed and ready. When a patient requests an ambulance on the website, this phone will ring the buzzer siren and display the request card here automatically.',
            textAlign: TextAlign.center,
            style: TextStyle(color: Colors.blueGrey, fontSize: 12, height: 1.4),
          ),
          const SizedBox(height: 20),
          OutlinedButton.icon(
            style: OutlinedButton.styleFrom(
              foregroundColor: Colors.amberAccent,
              side: const BorderSide(color: Colors.amberAccent),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            ),
            onPressed: _testBuzzerSound,
            icon: const Icon(Icons.volume_up, size: 18),
            label: const Text('Test Emergency Buzzer Sound', style: TextStyle(fontWeight: FontWeight.bold)),
          ),
        ],
      ),
    );
  }

  // The Arrived Request Card: Clicking opens Detail Page with Map & Stage 1/2 buttons
  Widget _buildRequestCard(Map<String, dynamic> emergency, Map<String, dynamic>? ambulance) {
    final callerPhone = emergency['caller_phone'] ?? '+91-9876543210';
    final category = emergency['category'] ?? emergency['emergency_type'] ?? 'CARDIAC';
    final severity = emergency['severity'] ?? 'CRITICAL';
    final isCritical = severity == 'CRITICAL';
    final activeRoute = emergency['stage1_route'];
    final eta = activeRoute?['total_duration_minutes'] ?? '2.5';
    final dist = activeRoute?['total_distance_km'] ?? '1.8';

    return GestureDetector(
      onTap: () => _openMissionDetail(emergency, ambulance),
      child: Container(
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          color: const Color(0xFF1E293B),
          borderRadius: BorderRadius.circular(24),
          border: Border.all(
            color: isCritical ? Colors.red.shade600 : Colors.blue.shade700,
            width: 2.0,
          ),
          boxShadow: [
            BoxShadow(
              color: isCritical ? Colors.red.shade900.withOpacity(0.4) : Colors.black26,
              blurRadius: 18,
              offset: const Offset(0, 8),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Card Header Badges
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: isCritical ? Colors.red.shade700 : Colors.amber.shade900,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        '$severity PRIORITY',
                        style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w900),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(
                        color: Colors.blue.shade900,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        category,
                        style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.bold),
                      ),
                    ),
                  ],
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: const Color(0xFF450A0A),
                    borderRadius: BorderRadius.circular(6),
                    border: Border.all(color: Colors.red.shade700),
                  ),
                  child: const Row(
                    children: [
                      Icon(Icons.touch_app, size: 14, color: Colors.redAccent),
                      SizedBox(width: 4),
                      Text('TAP CARD', style: TextStyle(color: Colors.redAccent, fontSize: 10, fontWeight: FontWeight.w900)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),

            // Patient Name & Caller
            Text(
              emergency['patient_name'] ?? 'Emergency Patient',
              style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 4),
            Row(
              children: [
                const Icon(Icons.person_pin, size: 14, color: Colors.blueGrey),
                const SizedBox(width: 6),
                Text(
                  'Reported by: ${emergency['caller_name'] ?? 'Bystander Helper'}',
                  style: const TextStyle(color: Colors.blueGrey, fontSize: 12, fontWeight: FontWeight.w500),
                ),
              ],
            ),
            const SizedBox(height: 14),

            // Pickup Location Box
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFF0F172A),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: Colors.blueGrey.shade800),
              ),
              child: Row(
                children: [
                  const Icon(Icons.place, color: Colors.redAccent, size: 22),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'PATIENT SCENE LOCATION',
                          style: TextStyle(color: Colors.grey, fontSize: 9, fontWeight: FontWeight.bold),
                        ),
                        Text(
                          emergency['pickup_address'] ?? 'Scene Coordinates Location',
                          style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.bold),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Telemetry Metric Chips
            Row(
              children: [
                Expanded(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    decoration: BoxDecoration(
                      color: const Color(0xFF0F172A),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: Colors.blue.shade800),
                    ),
                    child: Row(
                      children: [
                        const Icon(Icons.timer, color: Colors.lightBlueAccent, size: 16),
                        const SizedBox(width: 6),
                        Text('ETA: $eta mins', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 12)),
                      ],
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                    decoration: BoxDecoration(
                      color: const Color(0xFF0F172A),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: Colors.blue.shade800),
                    ),
                    child: Row(
                      children: [
                        const Icon(Icons.straighten, color: Colors.lightBlueAccent, size: 16),
                        const SizedBox(width: 6),
                        Text('Dist: $dist km', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 12)),
                      ],
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),

            // Big Action Button: OPEN DETAIL PAGE WITH MAP
            SizedBox(
              width: double.infinity,
              height: 52,
              child: ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: Colors.blue.shade600,
                  foregroundColor: Colors.white,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  elevation: 4,
                ),
                onPressed: () => _openMissionDetail(emergency, ambulance),
                icon: const Icon(Icons.map, size: 20),
                label: const Text(
                  'OPEN MAP & STAGE ACTIONS',
                  style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13, letterSpacing: 0.5),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
