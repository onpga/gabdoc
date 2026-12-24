import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'config.dart';

class GabApi {
  GabApi() {
    _dio = Dio(BaseOptions(
      baseUrl: AppConfig.apiBase,
      connectTimeout: const Duration(seconds: 20),
      receiveTimeout: const Duration(seconds: 25),
    ));
    _dio.interceptors.add(InterceptorsWrapper(onRequest: (o, h) async {
      final t = await token();
      if (t != null && t.isNotEmpty) o.headers['Authorization'] = 'Bearer $t';
      h.next(o);
    }));
  }

  late final Dio _dio;
  final _storage = const FlutterSecureStorage();

  static dynamic _unwrap(dynamic raw) {
    if (raw is Map && raw.containsKey('data')) {
      if (raw['error'] != null) {
        final err = raw['error'];
        if (err is Map && err['message'] != null) {
          throw DioException(
            requestOptions: RequestOptions(),
            message: err['message'].toString(),
          );
        }
      }
      return raw['data'];
    }
    return raw;
  }

  Future<String?> token() => _storage.read(key: 'token');

  Future<void> saveToken(String t) => _storage.write(key: 'token', value: t);

  Future<void> saveSession(Map<String, dynamic> login) async {
    await saveToken(login['accessToken'] as String);
    await _storage.write(key: 'user_email', value: login['email'] as String? ?? '');
    await _storage.write(key: 'user_name', value: login['fullName'] as String? ?? '');
    await _storage.write(key: 'user_role', value: login['role'] as String? ?? '');
  }

  Future<Map<String, String?>> userProfile() async {
    return {
      'email': await _storage.read(key: 'user_email'),
      'name': await _storage.read(key: 'user_name'),
      'role': await _storage.read(key: 'user_role'),
    };
  }

  Future<void> clearSession() async {
    await _storage.delete(key: 'token');
    await _storage.delete(key: 'user_email');
    await _storage.delete(key: 'user_name');
    await _storage.delete(key: 'user_role');
  }

  Future<void> clearToken() => clearSession();

  static String messageFromError(Object e) {
    if (e is DioException) {
      final data = e.response?.data;
      if (data is Map) {
        if (data['error'] is Map && data['error']['message'] != null) {
          return data['error']['message'].toString();
        }
        if (data['message'] != null) {
          final m = data['message'];
          if (m is List) return m.join(', ');
          return m.toString();
        }
      }
      return e.message ?? 'Erreur réseau';
    }
    return e.toString();
  }

  Future<Map<String, dynamic>> login(String email, String password) async {
    final r = await _dio.post('/api/v1/auth/login', data: {'email': email, 'password': password});
    return Map<String, dynamic>.from(_unwrap(r.data) as Map);
  }

  Future<Map<String, dynamic>> filters() async {
    final r = await _dio.get('/api/v1/practitioners/meta/filters');
    return Map<String, dynamic>.from(_unwrap(r.data) as Map);
  }

  Future<List<dynamic>> practitioners({
    String? q,
    String? city,
    String? specialty,
    bool videoOnly = false,
  }) async {
    final r = await _dio.get('/api/v1/practitioners', queryParameters: {
      if (q != null && q.isNotEmpty) 'q': q,
      if (city != null && city.isNotEmpty) 'city': city,
      if (specialty != null && specialty.isNotEmpty) 'specialty': specialty,
      if (videoOnly) 'type': 'VIDEO',
    });
    return _unwrap(r.data) as List<dynamic>;
  }

  Future<List<dynamic>> suggest(String q) async {
    final r = await _dio.get('/api/v1/search/suggest', queryParameters: {'q': q});
    final data = _unwrap(r.data) as Map;
    return (data['items'] as List<dynamic>? ?? []);
  }

  Future<Map<String, dynamic>> practitioner(String id) async {
    final r = await _dio.get('/api/v1/practitioners/$id');
    return Map<String, dynamic>.from(_unwrap(r.data) as Map);
  }

  Future<Map<String, dynamic>> slots(String id, {String? from}) async {
    final r = await _dio.get('/api/v1/practitioners/$id/slots', queryParameters: {
      if (from != null) 'from': from,
    });
    return Map<String, dynamic>.from(_unwrap(r.data) as Map);
  }

  Future<Map<String, dynamic>> book({
    required String practitionerId,
    required String startsAt,
    required bool video,
    String? consultationReason,
  }) async {
    final r = await _dio.post('/api/v1/appointments', data: {
      'practitionerId': practitionerId,
      'startsAt': startsAt,
      'type': video ? 'VIDEO' : 'IN_PERSON',
      if (consultationReason != null) 'consultationReason': consultationReason,
    });
    return Map<String, dynamic>.from(_unwrap(r.data) as Map);
  }

  Future<List<dynamic>> appointments() async {
    final r = await _dio.get('/api/v1/appointments');
    return _unwrap(r.data) as List<dynamic>;
  }

  Future<Map<String, dynamic>> videoToken(String appointmentId) async {
    final r = await _dio.get('/api/v1/appointments/$appointmentId/video-token');
    return Map<String, dynamic>.from(_unwrap(r.data) as Map);
  }

  Future<Map<String, dynamic>> visioState(String appointmentId) async {
    final r = await _dio.get('/api/v1/appointments/$appointmentId/visio-state');
    return Map<String, dynamic>.from(_unwrap(r.data) as Map);
  }

  Future<void> prolongVisio(String appointmentId) async {
    await _dio.post('/api/v1/appointments/$appointmentId/visio/prolong');
  }

  Future<void> endVisio(String appointmentId) async {
    await _dio.post('/api/v1/appointments/$appointmentId/visio/end');
  }
}