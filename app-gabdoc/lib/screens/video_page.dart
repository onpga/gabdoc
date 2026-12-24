import 'package:flutter/material.dart';
import 'package:livekit_client/livekit_client.dart';
import 'package:permission_handler/permission_handler.dart';

import '../api.dart';
import '../av_permissions.dart';
import '../widgets/bottom_primary_button.dart';

class VideoPage extends StatefulWidget {
  const VideoPage({super.key, required this.api, required this.appointmentId});
  final GabApi api;
  final String appointmentId;

  @override
  State<VideoPage> createState() => _VideoPageState();
}

class _VideoPageState extends State<VideoPage> {
  Room? room;
  EventsListener<RoomEvent>? _listener;
  var status = 'Connexion…';
  String? err;
  var remoteCount = 0;
  var needsSettings = false;

  @override
  void initState() {
    super.initState();
    _join();
  }

  Future<void> _join() async {
    if (!mounted) return;
    setState(() {
      err = null;
      needsSettings = false;
      status = 'Autorisation caméra et micro…';
    });

    final ok = await AvPermissions.ensure(context);
    if (!ok) {
      if (!mounted) return;
      final cam = await Permission.camera.status;
      final mic = await Permission.microphone.status;
      final blocked = AvPermissions.needsSettings(cam) || AvPermissions.needsSettings(mic);
      setState(() {
        needsSettings = blocked;
        status = 'Permissions requises';
        err = blocked
            ? 'Activez caméra et micro dans Paramètres → GabDoc → Autorisations.'
            : 'Autorisation refusée. Touchez Réessayer et acceptez la demande Android.';
      });
      return;
    }

    setState(() => status = 'Connexion…');
    try {
      final t = await widget.api.videoToken(widget.appointmentId);
      final url = t['url'] as String;
      final token = t['token'] as String;
      final r = Room(
        roomOptions: const RoomOptions(adaptiveStream: true, dynacast: true),
      );
      _listener = r.createListener()
        ..on<ParticipantConnectedEvent>((_) => _syncRemotes(r))
        ..on<ParticipantDisconnectedEvent>((_) => _syncRemotes(r))
        ..on<TrackSubscribedEvent>((_) => _syncRemotes(r))
        ..on<TrackUnsubscribedEvent>((_) => _syncRemotes(r))
        ..on<TrackPublishedEvent>((_) => _syncRemotes(r))
        ..on<AudioPlaybackStatusChanged>((_) async {
          if (!r.canPlaybackAudio) await r.startAudio();
        });
      await r.connect(
        url,
        token,
        connectOptions: const ConnectOptions(autoSubscribe: true),
      );
      await r.startAudio();
      await Hardware.instance.setSpeakerphoneOn(true);
      await r.localParticipant?.setCameraEnabled(true);
      await r.localParticipant?.setMicrophoneEnabled(true);
      _syncRemotes(r);
      if (mounted) {
        setState(() {
          room = r;
          status = 'En téléconsultation';
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          err = GabApi.messageFromError(e);
          status = 'Visio indisponible';
        });
      }
    }
  }

  void _syncRemotes(Room r) {
    if (!mounted) return;
    setState(() => remoteCount = r.remoteParticipants.length);
  }

  List<VideoTrack> _remoteVideos(Room r) {
    final tracks = <VideoTrack>[];
    for (final p in r.remoteParticipants.values) {
      for (final pub in p.videoTrackPublications) {
        final track = pub.track;
        if (track != null) tracks.add(track);
      }
    }
    return tracks;
  }

  @override
  void dispose() {
    _listener?.dispose();
    room?.disconnect();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final r = room;
    return Scaffold(
      appBar: AppBar(title: const Text('Téléconsultation')),
      body: Column(
        children: [
          Expanded(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: err != null
                  ? Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(err!, textAlign: TextAlign.center, style: const TextStyle(color: Colors.red)),
                          const SizedBox(height: 16),
                          if (needsSettings)
                            FilledButton(
                              onPressed: () => openAppSettings(),
                              child: const Text('Ouvrir les paramètres'),
                            )
                          else
                            FilledButton(
                              onPressed: _join,
                              child: const Text('Réessayer'),
                            ),
                        ],
                      ),
                    )
                  : r == null
                      ? Center(child: Text(status))
                      : _VideoLayout(room: r, remoteVideos: _remoteVideos(r)),
            ),
          ),
          if (r != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Text(
                remoteCount == 0 ? 'En attente de l’autre participant…' : '$remoteCount participant(s) connecté(s)',
                textAlign: TextAlign.center,
              ),
            ),
          const SizedBox(height: 8),
        ],
      ),
      bottomNavigationBar: BottomPrimaryButton(
        label: 'Quitter la visio',
        onPressed: () => Navigator.pop(context),
      ),
    );
  }
}

class _VideoLayout extends StatelessWidget {
  const _VideoLayout({required this.room, required this.remoteVideos});

  final Room room;
  final List<VideoTrack> remoteVideos;

  @override
  Widget build(BuildContext context) {
    VideoTrack? localTrack;
    final pubs = room.localParticipant?.videoTrackPublications;
    if (pubs != null && pubs.isNotEmpty) {
      localTrack = pubs.first.track;
    }

    return Column(
      children: [
        Expanded(
          flex: remoteVideos.isNotEmpty ? 3 : 1,
          child: remoteVideos.isEmpty
              ? Container(
                  alignment: Alignment.center,
                  decoration: BoxDecoration(color: Colors.black12, borderRadius: BorderRadius.circular(12)),
                  child: const Text('En attente de la caméra du praticien…'),
                )
              : ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: VideoTrackRenderer(remoteVideos.first),
                ),
        ),
        const SizedBox(height: 8),
        if (localTrack != null)
          SizedBox(
            height: 140,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: VideoTrackRenderer(localTrack),
            ),
          ),
      ],
    );
  }
}