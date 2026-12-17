import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:http/http.dart' as http;
import '../services/api_service.dart';

class DriverMissionDetailScreen extends StatefulWidget {
  final Map<String, dynamic> emergency;
  final Map<String, dynamic>? ambulance;

  const DriverMissionDetailScreen({
    super.key,
    required this.emergency,
    this.ambulance,
  });

  @override
  State<DriverMissionDetailScreen> createState() => _DriverMissionDetailScreenState();
}

class _DriverMissionDetailScreenState extends State<DriverMissionDetailScreen> {
  late Map<String, dynamic> _emergency;
  bool _isLoading = false;
  List<LatLng> _liveRoadPolyline = [];
  final MapController _mapController = MapController();

  @override
  void initState() {
    super.initState();
    _emergency = widget.emergency;
    _fetchLiveRealRoad();
  }

  Future<void> _fetchLiveRealRoad() async {
    final stage = _emergency['journey_stage'] ?? 'STAGE_1_DISPATCH_TO_PATIENT';
    final isStage2 = stage == 'PICKUP_CONFIRMED' || stage == 'EN_ROUTE_TO_HOSPITAL' || _emergency['stage2_route'] != null;
    final activeRoute = isStage2 ? _emergency['stage2_route'] : _emergency['stage1_route'];
    final rawCoords = (activeRoute?['coordinates'] as List?) ?? [];

    if (rawCoords.length >= 15) return;

    try {
      final ambLoc = widget.ambulance?['current_location'];
      final double startLat = (ambLoc?['lat'] as num?)?.toDouble() ?? 12.9352;
      final double startLon = (ambLoc?['lon'] as num?)?.toDouble() ?? 77.6145;

      final pickupCoord = _emergency['pickup_coordinate'];
      final double endLat = (pickupCoord?['lat'] as num?)?.toDouble() ?? 12.9350;
      final double endLon = (pickupCoord?['lon'] as num?)?.toDouble() ?? 77.6380;

      final url = Uri.parse('http://router.project-osrm.org/route/v1/driving/$startLon,$startLat;$endLon,$endLat?overview=full&geometries=geojson');
      final res = await http.get(url, headers: {'User-Agent': 'MediRouteEmergency/1.0'}).timeout(const Duration(seconds: 4));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        if (data['code'] == 'Ok' && data['routes'] != null && (data['routes'] as List).isNotEmpty) {
          final coordsList = data['routes'][0]['geometry']['coordinates'] as List;
          final List<LatLng> pts = [];
          for (final c in coordsList) {
            pts.add(LatLng((c[1] as num).toDouble(), (c[0] as num).toDouble()));
          }
          if (mounted && pts.isNotEmpty) {
            setState(() {
              _liveRoadPolyline = pts;
            });
          }
        }
      }
    } catch (_) {}
  }

  Future<void> _updateStage(String status) async {
    setState(() => _isLoading = true);
    final res = await ApiService.updateStatus(status);
    setState(() => _isLoading = false);

    if (res['success'] == true) {
      if (res['emergency'] != null) {
        setState(() {
          _emergency = res['emergency'];
        });
      }
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(res['message'] ?? 'Mission Stage Updated: $status'),
            backgroundColor: Colors.green.shade700,
          ),
        );
        // If completed, return to dashboard after brief pause
        if (status == 'ARRIVED_AT_HOSPITAL') {
          Future.delayed(const Duration(seconds: 1), () {
            if (mounted) Navigator.pop(context, true);
          });
        }
      }
    } else {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(res['message'] ?? 'Failed to update status'),
            backgroundColor: Colors.red.shade700,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final stage = _emergency['journey_stage'] ?? 'STAGE_1_DISPATCH_TO_PATIENT';
    final isStage2 = stage == 'PICKUP_CONFIRMED' || stage == 'EN_ROUTE_TO_HOSPITAL' || _emergency['stage2_route'] != null;
    final isCompleted = stage == 'ARRIVED_AT_HOSPITAL' || stage == 'COMPLETED';

    final activeRoute = isStage2 ? _emergency['stage2_route'] : _emergency['stage1_route'];
    final eta = activeRoute?['total_duration_minutes'] ?? '3.5';
    final dist = activeRoute?['total_distance_km'] ?? '2.1';
    final pathNodes = (activeRoute?['path_nodes'] as List?)?.join(' ➔ ') ?? 'N1 ➔ N19 ➔ N10';
    final patientName = _emergency['patient_name'] ?? 'Emergency Patient';
    final pickupAddress = _emergency['pickup_address'] ?? 'Scene Coordinates';
    final callerPhone = _emergency['caller_phone'] ?? '+91-9876543210';
    final category = _emergency['category'] ?? 'CARDIAC';

    // Extract coordinates for OpenStreetMap
    final pickupCoord = _emergency['pickup_coordinate'];
    final double pickupLat = (pickupCoord?['lat'] as num?)?.toDouble() ?? 12.9350;
    final double pickupLon = (pickupCoord?['lon'] as num?)?.toDouble() ?? 77.6380;
    final LatLng pickupLatLng = LatLng(pickupLat, pickupLon);

    final ambLoc = widget.ambulance?['current_location'];
    final double ambLat = (ambLoc?['lat'] as num?)?.toDouble() ?? 12.9352;
    final double ambLon = (ambLoc?['lon'] as num?)?.toDouble() ?? 77.6145;
    final LatLng ambLatLng = LatLng(ambLat, ambLon);

    final rawCoords = (activeRoute?['coordinates'] as List?) ?? [];
    final List<LatLng> polylinePoints = [];
    for (final c in rawCoords) {
      if (c is Map && c['lat'] != null && c['lon'] != null) {
        polylinePoints.add(LatLng((c['lat'] as num).toDouble(), (c['lon'] as num).toDouble()));
      }
    }

    final List<LatLng> pointsToDraw = _liveRoadPolyline.isNotEmpty
        ? _liveRoadPolyline
        : (polylinePoints.isNotEmpty ? polylinePoints : [ambLatLng, pickupLatLng]);

    final LatLng mapCenter = pointsToDraw.isNotEmpty
        ? pointsToDraw[pointsToDraw.length ~/ 2]
        : pickupLatLng;

    return Scaffold(
      backgroundColor: const Color(0xFF0F172A),
      body: Stack(
        children: [
          // 1. FULL SCREEN OPENSTREETMAP (EDGE-TO-EDGE PHONE DISPLAY)
          Positioned.fill(
            child: FlutterMap(
              mapController: _mapController,
              options: MapOptions(
                initialCenter: mapCenter,
                initialZoom: 14.5,
              ),
              children: [
                TileLayer(
                  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'com.example.frontend',
                ),
                PolylineLayer(
                  polylines: [
                    Polyline(
                      points: pointsToDraw,
                      strokeWidth: 6.0,
                      color: isStage2 ? const Color(0xFF10B981) : const Color(0xFF2563EB),
                    ),
                  ],
                ),
                MarkerLayer(
                  markers: [
                    // Ambulance / Station Marker
                    Marker(
                      point: ambLatLng,
                      width: 44,
                      height: 44,
                      child: Container(
                        decoration: BoxDecoration(
                          color: const Color(0xFF2563EB),
                          shape: BoxShape.circle,
                          border: Border.all(color: Colors.white, width: 2.5),
                          boxShadow: [
                            BoxShadow(color: Colors.black.withOpacity(0.4), blurRadius: 6),
                          ],
                        ),
                        child: const Icon(Icons.airport_shuttle, color: Colors.white, size: 22),
                      ),
                    ),
                    // Patient / Destination Marker
                    Marker(
                      point: pickupLatLng,
                      width: 48,
                      height: 48,
                      child: Container(
                        decoration: BoxDecoration(
                          color: const Color(0xFFDC2626),
                          shape: BoxShape.circle,
                          border: Border.all(color: Colors.white, width: 2.5),
                          boxShadow: [
                            BoxShadow(color: Colors.red.withOpacity(0.5), blurRadius: 10),
                          ],
                        ),
                        child: Icon(
                          isStage2 ? Icons.local_hospital : Icons.emergency,
                          color: Colors.white,
                          size: 24,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),

          // 2. TOP FLOATING NAVIGATION CONTROLS & PATIENT INFO CARD
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: SafeArea(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    // Top Floating Bar (Back Button + Stage Pill + Recenter Button)
                    Row(
                      children: [
                        // Back Button
                        Material(
                          color: Colors.transparent,
                          child: InkWell(
                            onTap: () => Navigator.pop(context),
                            borderRadius: BorderRadius.circular(14),
                            child: Container(
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: const Color(0xFF0F172A).withOpacity(0.92),
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: Colors.white12),
                                boxShadow: [
                                  BoxShadow(color: Colors.black.withOpacity(0.35), blurRadius: 8),
                                ],
                              ),
                              child: const Icon(Icons.arrow_back, color: Colors.white, size: 20),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),

                        // Stage Indicator Pill
                        Expanded(
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                            decoration: BoxDecoration(
                              color: const Color(0xFF0F172A).withOpacity(0.92),
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(color: Colors.white12),
                              boxShadow: [
                                BoxShadow(color: Colors.black.withOpacity(0.35), blurRadius: 8),
                              ],
                            ),
                            child: Row(
                              children: [
                                Container(
                                  width: 8,
                                  height: 8,
                                  decoration: BoxDecoration(
                                    color: isStage2 ? Colors.greenAccent : Colors.amberAccent,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    isStage2 ? 'STAGE 2: TO HOSPITAL' : 'STAGE 1: TO PATIENT',
                                    style: const TextStyle(
                                      color: Colors.white,
                                      fontSize: 11,
                                      fontWeight: FontWeight.w900,
                                      letterSpacing: 0.5,
                                    ),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),

                        // Recenter Map Button
                        Material(
                          color: Colors.transparent,
                          child: InkWell(
                            onTap: () {
                              _mapController.move(mapCenter, 14.5);
                            },
                            borderRadius: BorderRadius.circular(14),
                            child: Container(
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: const Color(0xFF0F172A).withOpacity(0.92),
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: Colors.white12),
                                boxShadow: [
                                  BoxShadow(color: Colors.black.withOpacity(0.35), blurRadius: 8),
                                ],
                              ),
                              child: const Icon(Icons.my_location, color: Colors.lightBlueAccent, size: 20),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),

                    // Floating Patient Details Card
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: const Color(0xFF0F172A).withOpacity(0.94),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: Colors.white12),
                        boxShadow: [
                          BoxShadow(color: Colors.black.withOpacity(0.4), blurRadius: 14, offset: const Offset(0, 4)),
                        ],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3.5),
                                decoration: BoxDecoration(
                                  color: Colors.red.shade700,
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Text(
                                  category,
                                  style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.bold),
                                ),
                              ),
                              Text(
                                'ETA: $eta min • $dist km',
                                style: const TextStyle(color: Colors.lightBlueAccent, fontWeight: FontWeight.bold, fontSize: 12),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          Text(
                            patientName,
                            style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w900),
                          ),
                          const SizedBox(height: 3),
                          Row(
                            children: [
                              const Icon(Icons.location_on, color: Colors.redAccent, size: 14),
                              const SizedBox(width: 4),
                              Expanded(
                                child: Text(
                                  pickupAddress,
                                  style: const TextStyle(color: Colors.white70, fontSize: 12),
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 3),
                          Row(
                            children: [
                              const Icon(Icons.phone, color: Colors.greenAccent, size: 14),
                              const SizedBox(width: 4),
                              Text(
                                'Caller: $callerPhone',
                                style: const TextStyle(color: Colors.greenAccent, fontSize: 12, fontWeight: FontWeight.bold),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),

          // 3. BOTTOM FLOATING ACTION BAR: WAYPOINT PILL & ACTION BUTTON
          Positioned(
            bottom: 0,
            left: 0,
            right: 0,
            child: SafeArea(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    // Real Street Routing Waypoints Badge
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      decoration: BoxDecoration(
                        color: const Color(0xFF0F172A).withOpacity(0.94),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: Colors.white12),
                        boxShadow: [
                          BoxShadow(color: Colors.black.withOpacity(0.35), blurRadius: 6),
                        ],
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.alt_route, color: Colors.lightBlueAccent, size: 14),
                          const SizedBox(width: 6),
                          Text(
                            pointsToDraw.length > 10
                                ? 'Real Street Routing: ${pointsToDraw.length} Road Waypoints'
                                : 'Corridor: $pathNodes',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 11,
                              fontFamily: 'monospace',
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 10),

                    // ONLY THE TWO STAGE ACTION BUTTONS
                    if (isCompleted) ...[
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(vertical: 16),
                        decoration: BoxDecoration(
                          color: Colors.green.shade900.withOpacity(0.92),
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(color: Colors.greenAccent),
                          boxShadow: [
                            BoxShadow(color: Colors.black.withOpacity(0.4), blurRadius: 8),
                          ],
                        ),
                        child: const Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Icon(Icons.check_circle, color: Colors.greenAccent, size: 24),
                            SizedBox(width: 8),
                            Text(
                              'Mission Completed • Handover Done',
                              style: TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.bold),
                            ),
                          ],
                        ),
                      ),
                    ] else if (!isStage2) ...[
                      // BUTTON FOR STAGE 1 COMPLETE
                      SizedBox(
                        width: double.infinity,
                        height: 60,
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: Colors.amber.shade700,
                            foregroundColor: Colors.white,
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
                            elevation: 8,
                          ),
                          onPressed: _isLoading ? null : () => _updateStage('PICKUP_CONFIRMED'),
                          icon: const Icon(Icons.location_on, size: 26),
                          label: const Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'COMPLETE STAGE 1',
                                style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15, letterSpacing: 0.5),
                              ),
                              Text(
                                'Arrived at Scene • Patient Onboard',
                                style: TextStyle(fontSize: 11, color: Colors.white70),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ] else ...[
                      // BUTTON FOR STAGE 2 COMPLETE
                      SizedBox(
                        width: double.infinity,
                        height: 60,
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: Colors.green.shade600,
                            foregroundColor: Colors.white,
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
                            elevation: 8,
                          ),
                          onPressed: _isLoading ? null : () => _updateStage('ARRIVED_AT_HOSPITAL'),
                          icon: const Icon(Icons.local_hospital, size: 26),
                          label: const Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'COMPLETE STAGE 2',
                                style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15, letterSpacing: 0.5),
                              ),
                              Text(
                                'Arrived at Hospital • Handover Complete',
                                style: TextStyle(fontSize: 11, color: Colors.white70),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
