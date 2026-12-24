import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'api.dart';
import 'screens/appointments_page.dart';
import 'screens/home_page.dart';
import 'screens/login_page.dart';
import 'screens/practitioner_detail_page.dart';
import 'screens/profile_page.dart';
import 'screens/search_results_page.dart';
import 'screens/video_page.dart';
import 'theme.dart';
import 'widgets/main_shell.dart';

class GabDocApp extends StatefulWidget {
  const GabDocApp({super.key});

  @override
  State<GabDocApp> createState() => _GabDocAppState();
}

class _GabDocAppState extends State<GabDocApp> {
  final api = GabApi();
  final _rootNavKey = GlobalKey<NavigatorState>();

  late final GoRouter router = GoRouter(
    navigatorKey: _rootNavKey,
    initialLocation: '/login',
    refreshListenable: _auth,
    redirect: (context, state) async {
      final t = await api.token();
      final authed = t != null && t.isNotEmpty;
      final onLogin = state.matchedLocation == '/login';
      if (!authed) return onLogin ? null : '/login';
      if (onLogin) return '/';
      return null;
    },
    routes: [
      GoRoute(
        path: '/login',
        builder: (_, __) => LoginPage(
          api: api,
          onOk: () {
            _auth.bump();
            router.go('/');
          },
        ),
      ),
      StatefulShellRoute.indexedStack(
        builder: (_, __, navigationShell) => MainShell(navigationShell: navigationShell),
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/',
                builder: (_, __) => HomePage(
                  api: api,
                  onSearch: ({required q, required city, required specialty, required videoOnly}) {
                    final qp = <String, String>{
                      if (q.isNotEmpty) 'q': q,
                      if (city.isNotEmpty) 'city': city,
                      if (specialty.isNotEmpty) 'specialty': specialty,
                      if (videoOnly) 'visio': '1',
                    };
                    router.push(Uri(path: '/search', queryParameters: qp).toString());
                  },
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/rdv',
                builder: (_, __) => AppointmentsPage(
                  api: api,
                  onVideo: (id) => router.push('/video/$id'),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/profil',
                builder: (_, __) => ProfilePage(
                  api: api,
                  onLogout: () async {
                    await api.clearSession();
                    _auth.bump();
                    router.go('/login');
                  },
                ),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        parentNavigatorKey: _rootNavKey,
        path: '/search',
        builder: (_, state) => SearchResultsPage(
          api: api,
          initialQ: state.uri.queryParameters['q'] ?? '',
          initialCity: state.uri.queryParameters['city'] ?? '',
          initialSpecialty: state.uri.queryParameters['specialty'] ?? '',
          videoOnly: state.uri.queryParameters['visio'] == '1',
          onBack: () => router.pop(),
          onPractitioner: (id) => router.push('/practitioner/$id'),
          onPractitionerSlot: (id, slot) => router.push(
            Uri(
              path: '/practitioner/$id',
              queryParameters: {'slot': slot},
            ).toString(),
          ),
        ),
      ),
      GoRoute(
        parentNavigatorKey: _rootNavKey,
        path: '/practitioner/:id',
        builder: (_, state) => PractitionerDetailPage(
          api: api,
          practitionerId: state.pathParameters['id']!,
          initialSlotIso: state.uri.queryParameters['slot'],
          onBack: () => router.pop(),
          onBooked: () {
            router.pop();
            router.go('/rdv');
          },
        ),
      ),
      GoRoute(
        parentNavigatorKey: _rootNavKey,
        path: '/video/:id',
        builder: (_, state) => VideoPage(
          api: api,
          appointmentId: state.pathParameters['id']!,
        ),
      ),
    ],
  );

  final _auth = _AuthRefresh();

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'GabDoc',
      theme: GabTheme.light(),
      routerConfig: router,
      debugShowCheckedModeBanner: false,
    );
  }
}

class _AuthRefresh extends ChangeNotifier {
  void bump() => notifyListeners();
}