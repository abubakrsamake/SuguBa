import 'dart:async';
import 'package:dio/dio.dart';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import '../providers.dart';
import 'driver_dashboard_screen.dart';

const _green = Color(0xFF176B4A);
const _darkGreen = Color(0xFF14543D);
const _gold = Color(0xFFC6A23B);
const _bamako = LatLng(12.6392, -8.0029);

class DriverMapHomeScreen extends ConsumerStatefulWidget {
  const DriverMapHomeScreen({super.key, this.embedded = false});
  final bool embedded;

  @override
  ConsumerState<DriverMapHomeScreen> createState() => _DriverMapHomeScreenState();
}

class _DriverMapHomeScreenState extends ConsumerState<DriverMapHomeScreen> {
  final MapController _mapController = MapController();
  Timer? _refreshTimer;
  Position? _position;
  Map<String, dynamic>? _mission;
  List<LatLng> _route = const [];
  bool _loading = true;
  bool _locationPermissionRequested = false;
  bool _available = false;
  bool _availabilityBusy = false;
  String? _error;
  int _tab = 0;

  @override
  void initState() {
    super.initState();
    _available = ref.read(driverAuthProvider).valueOrNull?.available ?? false;
    _refresh();
    _refreshTimer = Timer.periodic(const Duration(seconds: 25), (_) => _refresh());
  }

  @override
  void dispose() {
    _refreshTimer?.cancel();
    _mapController.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    if (!mounted) return;
    try {
      final permission = await Geolocator.checkPermission();
      var granted = permission == LocationPermission.always ||
          permission == LocationPermission.whileInUse;
      if (!granted && !_locationPermissionRequested &&
          permission != LocationPermission.deniedForever) {
        _locationPermissionRequested = true;
        final requested = await Geolocator.requestPermission();
        granted = requested == LocationPermission.always ||
            requested == LocationPermission.whileInUse;
      }
      Position? position;
      if (granted && await Geolocator.isLocationServiceEnabled()) {
        position = await Geolocator.getCurrentPosition(
          locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 12)),
        );
      }
      final result = await ref.read(driverApiClientProvider).request<Map<String, dynamic>>(
        path: '/orders',
        queryParameters: {'page': 1, 'limit': 50},
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      final orders = (result['items'] as List? ?? const [])
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .where((item) => item['status'] == 'CONFIRMED' || item['status'] == 'DELIVERING')
          .toList();
      orders.sort((a, b) {
        if (a['status'] == 'DELIVERING' && b['status'] != 'DELIVERING') return -1;
        if (b['status'] == 'DELIVERING' && a['status'] != 'DELIVERING') return 1;
        return 0;
      });
      final mission = orders.isEmpty ? null : orders.first;
      if (!mounted) return;
      setState(() {
        _position = position;
        _mission = mission;
        _loading = false;
        _error = null;
      });
      await _loadRoute();
    } catch (error) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = error.toString();
        });
      }
    }
  }

  LatLng? get _destination {
    final lat = _mission?['deliveryLatitude'];
    final lon = _mission?['deliveryLongitude'];
    if (lat is! num || lon is! num) return null;
    return LatLng(lat.toDouble(), lon.toDouble());
  }

  LatLng? get _pickup {
    final shop = _mission?['shop'];
    if (shop is! Map) return null;
    final lat = shop['latitude'] ?? shop['lat'];
    final lon = shop['longitude'] ?? shop['lng'] ?? shop['lon'];
    if (lat is! num || lon is! num) return null;
    return LatLng(lat.toDouble(), lon.toDouble());
  }

  Future<void> _loadRoute() async {
    final origin = _position;
    final destination = _destination;
    if (origin == null || destination == null) {
      if (mounted) {
        setState(() => _route = const []);
      }
      return;
    }
    final pickup = _pickup;
    final coordinates = <String>[
      '${origin.longitude},${origin.latitude}',
      if (pickup != null) '${pickup.longitude},${pickup.latitude}',
      '${destination.longitude},${destination.latitude}',
    ].join(';');
    try {
      final response = await Dio().get<Map<String, dynamic>>(
        'https://router.project-osrm.org/route/v1/driving/$coordinates',
        queryParameters: {'overview': 'full', 'geometries': 'polyline'},
        options: Options(receiveTimeout: const Duration(seconds: 12), sendTimeout: const Duration(seconds: 8)),
      );
      final routes = response.data?['routes'] as List? ?? const [];
      if (routes.isEmpty) return;
      final geometry = (routes.first as Map)['geometry'] as String?;
      if (geometry == null) return;
      final points = _decodePolyline(geometry);
      if (mounted) {
        setState(() => _route = points);
      }
    } catch (_) {
      if (mounted) {
        setState(() => _route = const []);
      }
    }
  }

  List<LatLng> _decodePolyline(String encoded) {
    final points = <LatLng>[];
    var index = 0;
    var lat = 0;
    var lon = 0;
    while (index < encoded.length) {
      var result = 0;
      var shift = 0;
      int byte;
      do {
        byte = encoded.codeUnitAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20 && index < encoded.length);
      lat += (result & 1) != 0 ? ~(result >> 1) : (result >> 1);
      result = 0;
      shift = 0;
      do {
        byte = encoded.codeUnitAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20 && index < encoded.length);
      lon += (result & 1) != 0 ? ~(result >> 1) : (result >> 1);
      points.add(LatLng(lat / 1e5, lon / 1e5));
    }
    return points;
  }

  Future<void> _setAvailability(bool value) async {
    if (_availabilityBusy) return;
    final previous = _available;
    setState(() { _available = value; _availabilityBusy = true; });
    try {
      await ref.read(driverApiClientProvider).request<Map<String, dynamic>>(
        method: 'PATCH',
        path: '/drivers/me/availability',
        data: {'available': value},
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
    } catch (error) {
      if (mounted) {
        setState(() => _available = previous);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('Disponibilité non modifiée : $error')));
      }
    } finally {
      if (mounted) {
        setState(() => _availabilityBusy = false);
      }
    }
  }

  String _orderNumber(String id) => 'SB-${id.length > 8 ? id.substring(id.length - 8).toUpperCase() : id.toUpperCase()}';

  String _money(dynamic value) {
    final amount = value is num ? value.toInt() : int.tryParse(value?.toString() ?? '') ?? 0;
    final digits = amount.toString();
    final out = StringBuffer();
    for (var i = 0; i < digits.length; i++) {
      if (i > 0 && (digits.length - i) % 3 == 0) out.write(' ');
      out.write(digits[i]);
    }
    return '$out FCFA';
  }

  void _openMission() {
    final id = _mission?['id'] as String?;
    if (id == null) return;
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => DriverDeliveryDetailScreen(orderId: id, onChanged: _refresh),
    ));
  }

  void _openHistory() {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => const DriverDeliveriesScreen(),
    ));
  }

  void _openProfile() {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => const DriverDashboardScreen(),
    ));
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(driverAuthProvider).valueOrNull;
    final center = _position == null
        ? (_destination ?? _bamako)
        : LatLng(_position!.latitude, _position!.longitude);
    final destination = _destination;
    return Scaffold(
      backgroundColor: const Color(0xFFF7F7F4),
      body: SafeArea(
        child: Column(children: [
          _header(session?.name ?? 'Livreur'),
          Expanded(
            child: Stack(children: [
              FlutterMap(
                mapController: _mapController,
                options: MapOptions(initialCenter: center, initialZoom: 14.2),
                children: [
                  TileLayer(
                    urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                    userAgentPackageName: 'com.example.suguba_driver',
                    maxZoom: 19,
                  ),
                  if (_route.length > 1)
                    PolylineLayer(polylines: [
                      Polyline(points: _route, strokeWidth: 6, color: _darkGreen),
                      Polyline(points: _route, strokeWidth: 2, color: _gold),
                    ]),
                  MarkerLayer(markers: [
                    if (_pickup != null)
                      Marker(
                        point: _pickup!,
                        width: 48, height: 54,
                        child: const Icon(Icons.store, color: _gold, size: 40),
                      ),
                    if (_position != null)
                      Marker(
                        point: LatLng(_position!.latitude, _position!.longitude),
                        width: 46, height: 46,
                        child: const Icon(Icons.my_location, color: _darkGreen, size: 34),
                      ),
                    if (destination != null)
                      Marker(
                        point: destination,
                        width: 52, height: 58,
                        child: const Icon(Icons.location_on, color: _green, size: 48),
                      ),
                  ]),
                  ExpandableAttributionLayer(
                    expandedBuilder: (context) => const Padding(
                      padding: EdgeInsets.all(8),
                      child: Text('© OpenStreetMap contributors'),
                    ),
                  ),
                ],
              ),
              Positioned(
                top: 14, left: 16,
                child: DecoratedBox(
                  decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(24),
                    boxShadow: const [BoxShadow(color: Color(0x22000000), blurRadius: 10)]),
                  child: const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 14, vertical: 9),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      Icon(Icons.location_on, color: _green, size: 18),
                      SizedBox(width: 6),
                      Text('Bamako, Mali', style: TextStyle(fontWeight: FontWeight.w600)),
                    ]),
                  ),
                ),
              ),
              Positioned(
                right: 14, bottom: 250,
                child: Column(children: [
                  _mapButton(Icons.near_me, () {
                    if (_position != null) {
                      _mapController.move(
                        LatLng(_position!.latitude, _position!.longitude), 16);
                    }
                  }),
                  const SizedBox(height: 9),
                  _mapButton(Icons.my_location, _refresh),
                ]),
              ),
              if (_loading)
                const Positioned(top: 70, right: 16, child: CircularProgressIndicator()),
              if (_error != null && _mission == null)
                Positioned(top: 66, left: 16, right: 16,
                  child: Material(color: Colors.white, borderRadius: BorderRadius.circular(12),
                    child: Padding(padding: const EdgeInsets.all(12), child: Text(
                      'Actualisation impossible. Vérifie ta connexion puis actualise la carte.',
                      style: TextStyle(color: Colors.red.shade700),
                    )))),
              Positioned(left: 12, right: 12, bottom: 12, child: _missionCard()),
            ]),
          ),
          if (!widget.embedded) _bottomBar(),
        ]),
      ),
    );
  }

  Widget _header(String name) {
    final initials = name.trim().isEmpty ? 'L' : name.trim().substring(0, 1).toUpperCase();
    return Container(
      color: Colors.white,
      padding: const EdgeInsets.fromLTRB(18, 12, 18, 14),
      child: Row(children: [
        const Text('SUGUBA', style: TextStyle(fontSize: 27, fontWeight: FontWeight.w900,
          letterSpacing: -1, color: _darkGreen)),
        const SizedBox(width: 5),
        const Icon(Icons.delivery_dining, color: _gold, size: 29),
        const Spacer(),
        Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
          Text(_available ? 'EN LIGNE' : 'HORS LIGNE',
            style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: _darkGreen)),
          Switch(value: _available, onChanged: _availabilityBusy ? null : _setAvailability,
            activeThumbColor: Colors.white, activeTrackColor: _green),
        ]),
        const SizedBox(width: 8),
        InkWell(onTap: _openProfile, borderRadius: BorderRadius.circular(30),
          child: CircleAvatar(backgroundColor: _green, child: Text(initials,
            style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold)))),
      ]),
    );
  }

  Widget _missionCard() {
    final mission = _mission;
    if (mission == null) {
      return Card(
        elevation: 8, color: Colors.white, shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: const BorderSide(color: _green, width: 1.5)),
        child: Padding(padding: const EdgeInsets.all(18), child: Column(
          crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Row(children: const [
              Icon(Icons.check_circle_outline, color: _green),
              SizedBox(width: 8),
              Text('AUCUNE NOUVELLE MISSION', style: TextStyle(color: _darkGreen, fontWeight: FontWeight.w800)),
            ]),
            const SizedBox(height: 9),
            Text(_available
              ? 'Tu es disponible. Les commandes qui te sont affectées apparaîtront ici.'
              : 'Active le mode en ligne pour recevoir les nouvelles affectations.',
              style: const TextStyle(color: Colors.black54)),
            Align(alignment: Alignment.centerRight, child: TextButton.icon(
              onPressed: _loading ? null : _refresh,
              icon: const Icon(Icons.refresh), label: const Text('Actualiser'),
            )),
          ],
        )),
      );
    }
    final shop = (mission['shop'] as Map?)?['name']?.toString() ?? 'Boutique';
    final customer = (mission['customer'] as Map?)?['name']?.toString() ?? 'Client';
    final address = (mission['deliveryAddress'] ?? mission['deliveryNeighborhood'] ?? 'Adresse non renseignée').toString();
    final active = mission['status'] == 'DELIVERING';
    return Card(
      elevation: 10, color: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: _green, width: 1.5)),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
          Row(children: [
            Expanded(child: Text(active ? 'LIVRAISON EN COURS' : 'COMMANDE AFFECTÉE',
              style: const TextStyle(color: _gold, fontWeight: FontWeight.w900, letterSpacing: .3))),
            Container(padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
              decoration: BoxDecoration(color: const Color(0xFFFFF5D8), borderRadius: BorderRadius.circular(20)),
              child: Text(active ? 'En cours' : 'À démarrer',
                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700))),
          ]),
          const Divider(height: 18),
          Row(children: [
            const Icon(Icons.storefront, color: _gold, size: 18),
            const SizedBox(width: 7),
            Expanded(child: Text('Enlèvement : $shop', maxLines: 1, overflow: TextOverflow.ellipsis)),
          ]),
          const SizedBox(height: 7),
          Row(children: [
            const Icon(Icons.location_on, color: _green, size: 18),
            const SizedBox(width: 7),
            Expanded(child: Text('Livraison : $address', maxLines: 2, overflow: TextOverflow.ellipsis)),
          ]),
          const SizedBox(height: 8),
          Text('Commande ${_orderNumber(mission['id'].toString())}  ·  $customer',
            style: const TextStyle(color: Colors.black54, fontSize: 12)),
          Text('Paiement : ${mission['paymentMethod'] ?? 'À vérifier'}',
            style: const TextStyle(color: Colors.black54, fontSize: 12)),
          const Divider(height: 18),
          Row(children: [
            Expanded(child: Text(_money(mission['totalAmount']),
              style: const TextStyle(fontSize: 23, color: _darkGreen, fontWeight: FontWeight.w900))),
            OutlinedButton(onPressed: _refresh, child: const Text('Actualiser')),
          ]),
          SizedBox(width: double.infinity, child: FilledButton.icon(
            style: FilledButton.styleFrom(backgroundColor: _green, foregroundColor: Colors.white,
              side: const BorderSide(color: _gold, width: 1.5), padding: const EdgeInsets.symmetric(vertical: 13)),
            onPressed: _openMission,
            icon: const Icon(Icons.navigation),
            label: const Text('OUVRIR LA LIVRAISON', style: TextStyle(fontWeight: FontWeight.bold)),
          )),
        ]),
      ),
    );
  }

  Widget _mapButton(IconData icon, VoidCallback onPressed) => Material(
    color: Colors.white, elevation: 4, borderRadius: BorderRadius.circular(12),
    child: InkWell(onTap: onPressed, borderRadius: BorderRadius.circular(12),
      child: SizedBox(width: 46, height: 46, child: Icon(icon, color: _darkGreen))),
  );

  Widget _bottomBar() => Container(
    decoration: const BoxDecoration(color: Colors.white,
      border: Border(top: BorderSide(color: Color(0xFFE8E8E2)))),
    padding: const EdgeInsets.only(top: 7, bottom: 5),
    child: Row(children: [
      _navItem(0, Icons.delivery_dining, 'Accueil', () => setState(() => _tab = 0)),
      _navItem(1, Icons.account_balance_wallet_outlined, 'Gains', () => setState(() => _tab = 1)),
      _navItem(2, Icons.history, 'Historique', _openHistory),
      _navItem(3, Icons.person_outline, 'Profil', _openProfile),
    ]),
  );

  Widget _navItem(int index, IconData icon, String label, VoidCallback action) => Expanded(
    child: InkWell(onTap: () {
      if (index == 1) {
        showDialog<void>(context: context, builder: (_) => AlertDialog(
          title: const Text('Mes gains'),
          content: const Text('Le calcul des gains sera activé après validation du barème de rémunération dans le cahier économique SuguBa.'),
          actions: [TextButton(onPressed: () => Navigator.pop(context), child: const Text('Fermer'))],
        ));
      } else {
        setState(() => _tab = index);
        action();
      }
    }, child: Padding(padding: const EdgeInsets.symmetric(vertical: 5),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, color: _tab == index ? _green : Colors.blueGrey, size: 24),
        const SizedBox(height: 3),
        Text(label, style: TextStyle(fontSize: 11, color: _tab == index ? _green : Colors.blueGrey,
          fontWeight: _tab == index ? FontWeight.w700 : FontWeight.normal)),
        if (_tab == index) const Padding(padding: EdgeInsets.only(top: 2),
          child: CircleAvatar(radius: 2.5, backgroundColor: _gold)),
      ]),
    )),
  );
}
