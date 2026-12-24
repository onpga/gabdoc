const minute = 60_000;
const fileTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

function countdown(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function deviceError(error, device) {
  switch (error.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return `${device} : autorisez l’accès dans les réglages du navigateur, puis réessayez.`;
    case 'NotFoundError':
    case 'OverconstrainedError':
      return `${device} : aucun appareil compatible détecté.`;
    case 'NotReadableError':
      return `${device} : fermez les autres applications qui utilisent cet appareil.`;
    default:
      return `${device} indisponible. Vérifiez vos réglages et réessayez.`;
  }
}

export async function videoRoom(id, ctx) {
  const { root, api, apiUpload, esc, toast, confirmModal, fmtTime, fmtDate, isPrac, icon, signal } = ctx;
  const path = `/api/v1/appointments/${encodeURIComponent(id)}`;
  const back = `#/rdv/${encodeURIComponent(id)}`;
  const $ = selector => root.querySelector(selector);
  const button = (name, text, style = 'ghost') =>
    `<button type="button" class="btn btn-${style} vr-${name}">${text}</button>`;
  const returnLink = `<a class="vr-back" href="${back}">${icon('left')} Retour au rendez-vous</a>`;
  const peer = isPrac() ? 'votre patient' : 'votre praticien';

  async function load() {
    if (signal.aborted) return;
    root.innerHTML = `<section class="vr-room">${returnLink}
      <div class="panel vr-loading" role="status">Vérification du rendez-vous…</div></section>`;
    let appt, state;
    try {
      [appt, state] = await Promise.all([api('GET', path), api('GET', `${path}/visio-state`)]);
    } catch (error) {
      if (!signal.aborted) unavailable(error.message || 'Vérifiez votre connexion.');
      return;
    }
    if (signal.aborted) return;
    if (!state.joinable) {
      unavailable(state.joinMessage, state.phase);
      return;
    }
    setup(appt, state);
  }

  function unavailable(reason, phase) {
    const closed = phase === 'closed' || phase === 'ended';
    root.innerHTML = `<section class="vr-room">${returnLink}
      <div class="panel stack" role="status">
        <h1>${closed ? 'Consultation terminée' : 'Visio indisponible'}</h1>
        <p>${esc(reason)}</p>
        ${closed ? '' : `<div>${button('retry', 'Réessayer', 'primary')}</div>`}
      </div></section>`;
    if (!closed) $('.vr-retry').onclick = load;
  }

  function setup(appt, initial) {
    root.innerHTML = `<section class="vr-room">
      ${returnLink}
      <header class="page-head vr-head">
        <div>
          <h1>Préparer ma visio</h1>
          <p>${esc(appt.displayName)} <span class="muted">· ${esc(fmtDate(appt.startsAt))} · ${appt.durationMinutes} min</span></p>
        </div>
        <div class="vr-clock">${icon('clock')}<span class="vr-clock-label"></span><strong role="timer"></strong></div>
      </header>
      <p class="vr-network err" role="status"></p>
      <div class="vr-warning" hidden>
        <p role="status"></p>
        <div class="row-actions">
          ${button('prolong', `Prolonger de ${appt.durationMinutes} min`, 'primary')}
          ${button('end', 'Terminer', 'danger')}
        </div>
        <p class="err" role="alert"></p>
      </div>
      <div class="vr-layout">
        <div class="vr-call">
          <div class="vr-stage">
            <video class="vr-remote" aria-label="Vidéo à distance" autoplay playsinline hidden></video>
            <audio autoplay playsinline></audio>
            <div class="vr-placeholder">
              ${icon('video')}
              <strong>Votre aperçu</strong>
              <span>Testez la caméra pour voir votre image.</span>
            </div>
            <video class="vr-local" aria-label="Votre vidéo" muted autoplay playsinline hidden></video>
          </div>
          <div class="vr-controls row-actions" hidden>
            ${button('camera', icon('video') + '<span>Caméra</span>')}
            ${button('mic', icon('mic') + '<span>Micro</span>')}
            ${button('flip', 'Changer de caméra')}
            ${button('audio', 'Activer le son')}
            ${button('leave', 'Quitter', 'danger')}
          </div>
          <p class="vr-media-error err" role="alert"></p>
        </div>
        <aside class="vr-aside">
          <section class="panel vr-prep">
            <h2>Avant d’entrer</h2>
            <p class="muted">Vous seul voyez et entendez ces essais.</p>
            <div class="vr-device">
              <div>Caméra<small>Non testée</small></div>
              ${button('test-camera', 'Tester')}
            </div>
            <div class="vr-device">
              <div>Micro<small>Non testé</small><meter min="0" max="1" value="0" aria-label="Niveau du micro" hidden></meter></div>
              ${button('test-mic', 'Tester')}
            </div>
            <div class="vr-device">
              <div>Son<small>Non testé</small></div>
              ${button('test-sound', 'Écouter')}
            </div>
            <p class="vr-settings muted">À l’entrée : caméra et micro activés.</p>
            ${button('join', 'Entrer dans la salle ' + icon('arrow'), 'primary')}
            <p class="vr-join-error err" role="alert"></p>
          </section>
          <section class="panel vr-session" hidden>
            <h2>Dans la salle</h2>
            <p role="status"></p>
            <p class="muted vr-listen"></p>
          </section>
          <section class="panel vr-document" hidden>
            <h2>Document de séance</h2>
            <label class="field">Partager avec ${peer}
              <input type="file" accept="${fileTypes.join(',')}">
            </label>
            <small class="muted">PDF, JPEG, PNG ou WebP · 8 Mo maximum</small>
            ${button('upload', 'Envoyer le document')}
            <p role="status"></p>
          </section>
        </aside>
      </div>
    </section>`;

    const roomView = $('.vr-room');
    const local = $('.vr-local');
    const remote = $('.vr-remote');
    const audio = $('audio');
    const placeholder = $('.vr-placeholder');
    const mediaError = $('.vr-media-error');
    const session = $('.vr-session p');
    const preview = { camera: null, mic: null };
    const enabled = { camera: true, mic: true };
    const attached = new Map();
    const meter = $('meter');
    let room, sdk, micContext, soundContext, meterTimer, clockTimer;
    let stopped = false;
    let joining = false;
    let busy = false;
    let changing = false;
    let revision = 0;
    let syncing = false;
    let stale = false;
    let nextSync = 0;
    let end, limit, offset;

    function stopTest(kind) {
      preview[kind]?.stop();
      preview[kind] = null;
      if (kind === 'camera') {
        local.srcObject = null;
        local.hidden = true;
        placeholder.hidden = false;
      } else {
        clearInterval(meterTimer);
        meter.hidden = true;
        micContext?.close().catch(() => {});
        micContext = null;
      }
    }

    function stopPreview() {
      stopTest('camera');
      stopTest('mic');
      soundContext?.close().catch(() => {});
      soundContext = null;
    }

    function disconnect() {
      const old = room;
      room = null;
      for (const [element, track] of attached) track.detach(element);
      attached.clear();
      if (old) {
        old.localParticipant.trackPublications.forEach(pub => pub.track?.stop());
        old.disconnect().catch(() => {});
      }
      for (const element of [local, remote, audio]) {
        element.srcObject = null;
        element.hidden = true;
      }
    }

    function cleanup() {
      if (stopped) return;
      stopped = true;
      clearInterval(clockTimer);
      stopPreview();
      disconnect();
      window.removeEventListener('pagehide', cleanup);
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
      document.removeEventListener('visibilitychange', resume);
    }

    function finish(message) {
      cleanup();
      $('.vr-clock').hidden = $('.vr-warning').hidden = $('.vr-call').hidden = $('.vr-prep').hidden = true;
      $('.vr-network').textContent = '';
      $('.vr-session').hidden = $('.vr-document').hidden = false;
      $('.vr-session h2').textContent = 'Fin de séance';
      $('h1').textContent = 'Consultation terminée';
      session.textContent = message;
      $('.vr-listen').textContent = '';
      roomView.classList.add('vr-finished');
      $('.vr-back').focus();
    }

    signal.addEventListener('abort', cleanup, { once: true });
    window.addEventListener('pagehide', cleanup);
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    document.addEventListener('visibilitychange', resume);

    function network() {
      $('.vr-network').textContent = !navigator.onLine ? 'Hors ligne. Vérifiez votre connexion.'
        : stale ? 'Horaires non actualisés. Nouvelle tentative automatique…' : '';
      if (navigator.onLine) sync();
    }

    function resume() {
      if (!document.hidden) sync();
    }

    // Interpolate between server snapshots; never use the device clock as the deadline.
    function applyState(state) {
      if (stopped) return;
      if (!state.joinable) {
        finish(state.joinMessage);
        return;
      }
      const now = Date.parse(state.serverTime);
      offset = now - performance.now();
      end = Date.parse(state.effectiveEndsAt);
      limit = Date.parse(state.windowEndsAt);
      stale = false;
      $('.vr-network').textContent = '';
      nextSync = performance.now() + (limit - now < 5000 ? 1000 : end - now <= 2 * minute ? 3000 : 8000);
      tick();
    }

    async function sync() {
      if (stopped || syncing || changing || joining) return;
      syncing = true;
      const version = revision;
      try {
        const state = await api('GET', `${path}/visio-state`);
        if (version === revision) applyState(state);
      } catch {
        if (stopped || version !== revision) return;
        stale = true;
        nextSync = performance.now() + 3000;
        $('.vr-network').textContent = 'Horaires non actualisés. Nouvelle tentative automatique…';
      } finally {
        syncing = false;
      }
    }

    function tick() {
      const now = performance.now() + offset;
      const left = end - now;
      if (now > limit) {
        finish('La fenêtre de visio est fermée. Vous pouvez encore partager un document.');
        return;
      }
      if (performance.now() >= nextSync) sync();
      const expired = left <= 0;
      $('.vr-clock-label').textContent = expired ? 'Fermeture dans' : 'Fin du créneau dans';
      $('.vr-clock strong').textContent = countdown(expired ? limit - now : left);
      let message = '';
      if (expired) message = `Créneau écoulé. Sans prolongation, la salle fermera à ${fmtTime(new Date(limit).toISOString())}.`;
      else if (left <= minute) message = 'Dernière minute du créneau. La salle restera ouverte deux minutes de plus.';
      else if (left <= 2 * minute) message = 'Il reste moins de deux minutes. Vous pouvez prolonger la consultation.';
      else if (left <= 5 * minute) message = 'Le créneau se termine dans moins de cinq minutes.';
      const banner = $('.vr-warning p');
      if (banner.textContent !== message) banner.textContent = message;
      $('.vr-warning').hidden = !message;
      $('.vr-warning .row-actions').hidden = !room || joining || left > 2 * minute;
    }

    async function changeSession(action) {
      if (stopped || changing || !room) return;
      const ending = action === 'end';
      if (ending && !await confirmModal('Terminer la consultation ?', 'La salle fermera pour vous et votre interlocuteur.', 'Terminer')) return;
      if (stopped || changing || !room || performance.now() + offset > limit) return;
      changing = true;
      revision++;
      $('.vr-end').disabled = $('.vr-prolong').disabled = true;
      $('.vr-warning .err').textContent = '';
      try {
        const result = await api('POST', `${path}/visio/${action}`);
        if (stopped) return;
        if (ending) finish('Vous avez terminé la consultation.');
        else {
          applyState(result.visio);
          toast('Consultation prolongée');
        }
      } catch (error) {
        if (!stopped) $('.vr-warning .err').textContent = error.message || 'Action impossible. Réessayez.';
        nextSync = 0;
      } finally {
        changing = false;
        $('.vr-end').disabled = $('.vr-prolong').disabled = false;
      }
    }

    $('.vr-prolong').onclick = () => changeSession('prolong');
    $('.vr-end').onclick = () => changeSession('end');

    function prepControls() {
      const settings = [enabled.camera ? 'caméra active' : 'caméra coupée', enabled.mic ? 'micro actif' : 'micro coupé'];
      $('.vr-settings').textContent = `À l’entrée : ${settings.join(', ')}.`;
      for (const kind of ['camera', 'mic', 'sound']) {
        const btn = $(`.vr-test-${kind}`);
        btn.disabled = busy || joining;
        if (kind !== 'sound') {
          btn.textContent = preview[kind] ? 'Couper' : 'Tester';
          btn.setAttribute('aria-label', `${btn.textContent} ${kind === 'camera' ? 'la caméra' : 'le micro'}`);
        } else btn.setAttribute('aria-label', 'Écouter un son de test');
      }
      $('.vr-join').disabled = busy || joining;
      $('.vr-join').innerHTML = joining ? 'Connexion…' : `Entrer dans la salle ${icon('arrow')}`;
    }

    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    function measureMic(stream) {
      if (!AudioEngine) return;
      micContext = new AudioEngine();
      const analyser = micContext.createAnalyser();
      micContext.createMediaStreamSource(stream).connect(analyser);
      const bins = new Uint8Array(analyser.frequencyBinCount);
      meter.hidden = false;
      meterTimer = setInterval(() => {
        analyser.getByteFrequencyData(bins);
        meter.value = Math.max(...bins) / 255;
      }, 120);
    }

    async function test(kind) {
      const camera = kind === 'camera';
      const label = camera ? 'Caméra' : 'Micro';
      const status = $(`.vr-test-${kind}`).parentElement.querySelector('small');
      mediaError.textContent = '';
      if (preview[kind]) {
        stopTest(kind);
        enabled[kind] = false;
        status.textContent = camera ? 'Coupée' : 'Coupé';
        prepControls();
        return;
      }
      busy = true;
      prepControls();
      status.textContent = 'Autorisation…';
      try {
        const stream = await navigator.mediaDevices.getUserMedia(camera ? { video: { facingMode: 'user' } } : { audio: true });
        if (stopped) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        preview[kind] = stream.getTracks()[0];
        if (camera) {
          local.srcObject = stream;
          local.hidden = false;
          placeholder.hidden = true;
        } else measureMic(stream);
        enabled[kind] = true;
        status.textContent = camera ? 'Aperçu actif' : 'Parlez pour tester';
      } catch (error) {
        if (stopped) return;
        stopTest(kind);
        enabled[kind] = false;
        status.textContent = 'Indisponible';
        mediaError.textContent = deviceError(error, label);
      } finally {
        busy = false;
        if (!stopped) prepControls();
      }
    }

    $('.vr-test-camera').onclick = () => test('camera');
    $('.vr-test-mic').onclick = () => test('mic');
    $('.vr-test-sound').onclick = async event => {
      const status = event.currentTarget.parentElement.querySelector('small');
      try {
        soundContext ??= new AudioEngine();
        const context = soundContext;
        await context.resume();
        if (stopped || context !== soundContext) return;
        const tone = context.createOscillator();
        const gain = context.createGain();
        gain.gain.setValueAtTime(0.09, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.5);
        tone.connect(gain).connect(context.destination);
        tone.start();
        tone.stop(context.currentTime + 0.5);
        status.textContent = 'Son entendu ?';
      } catch {
        status.textContent = 'Vérifiez le volume';
      }
    };

    function attach(element, track) {
      const current = attached.get(element);
      if (current !== track) {
        current?.detach(element);
        attached.delete(element);
        if (track) {
          attached.set(element, track);
          track.attach(element);
        }
      }
      element.hidden = !track || element === audio;
    }

    function renderCall() {
      if (!room || joining) return;
      const { Camera, Microphone } = sdk.Track.Source;
      const participant = room.localParticipant;
      const other = room.remoteParticipants.values().next().value;
      const camera = participant.getTrackPublication(Camera);
      const video = other?.getTrackPublication(Camera);
      const mic = other?.getTrackPublication(Microphone);
      attach(local, camera?.isMuted ? null : camera?.track);
      local.classList.toggle('vr-back-camera', camera?.track?.mediaStreamTrack.getSettings().facingMode === 'environment');
      attach(remote, video?.isMuted ? null : video?.track);
      attach(audio, mic?.isMuted ? null : mic?.track);
      placeholder.hidden = !remote.hidden;
      $('.vr-placeholder strong').textContent = other ? appt.displayName : 'Vous êtes dans la salle';
      $('.vr-placeholder span').textContent = other ? 'Caméra à distance coupée ou en attente.' : `En attente de ${peer}…`;
      session.textContent = other ? `${appt.displayName} est en ligne.${mic?.isMuted ? ' Micro coupé.' : ''}` : `En attente de ${peer}…`;
      $('.vr-listen').textContent = room.canPlaybackAudio ? '' : 'Activez le son pour entendre votre interlocuteur.';
      for (const [name, label, on] of [['camera', 'Caméra', participant.isCameraEnabled], ['mic', 'Micro', participant.isMicrophoneEnabled]]) {
        const control = $(`.vr-${name}`);
        control.setAttribute('aria-pressed', String(on));
        control.setAttribute('aria-label', label);
        control.querySelector('span').textContent = `${label} ${on ? 'activé' : 'coupé'}${name === 'camera' ? 'e' : ''}`;
        control.disabled = busy;
      }
      $('.vr-flip').disabled = busy || !participant.isCameraEnabled;
    }

    function resetCall(reason) {
      if (stopped) return;
      disconnect();
      joining = busy = false;
      roomView.classList.remove('vr-live');
      $('.vr-prep').hidden = placeholder.hidden = false;
      $('.vr-controls').hidden = $('.vr-session').hidden = true;
      $('h1').textContent = 'Préparer ma visio';
      $('.vr-placeholder strong').textContent = 'Votre aperçu';
      $('.vr-placeholder span').textContent = 'Testez la caméra pour voir votre image.';
      $('.vr-join-error').textContent = reason;
      prepControls();
      tick();
      sync();
    }

    async function join() {
      if (stopped || joining || busy) return;
      joining = true;
      revision++;
      stopPreview();
      prepControls();
      mediaError.textContent = $('.vr-join-error').textContent = '';
      for (const kind of ['camera', 'mic']) {
        $(`.vr-test-${kind}`).parentElement.querySelector('small').textContent = enabled[kind] ? 'À tester' : 'Désactivé';
      }
      let ticket;
      try {
        sdk ??= await import('https://cdn.jsdelivr.net/npm/livekit-client@2.9.9/+esm');
        if (stopped) return;
        ticket = await api('GET', `${path}/video-token`);
      } catch (error) {
        resetCall(sdk ? error.message : 'Service vidéo inaccessible. Vérifiez votre connexion puis réessayez.');
        return;
      }
      if (stopped) return;
      applyState(ticket.visio);
      if (stopped) return;
      const call = new sdk.Room({ adaptiveStream: true });
      room = call;
      const events = sdk.RoomEvent;
      for (const event of [events.TrackSubscribed, events.TrackUnsubscribed, events.TrackMuted,
        events.TrackUnmuted, events.ParticipantConnected, events.ParticipantDisconnected,
        events.LocalTrackUnpublished, events.AudioPlaybackStatusChanged]) {
        call.on(event, () => { if (room === call) renderCall(); });
      }
      call.on(events.Reconnecting, () => {
        if (room === call) session.textContent = 'Connexion interrompue. Reconnexion en cours…';
      });
      call.on(events.Reconnected, () => {
        if (room !== call) return;
        renderCall();
        sync();
      });
      call.on(events.Disconnected, () => {
        if (room === call) resetCall('Connexion interrompue. Vous pouvez rejoindre la salle à nouveau.');
      });
      try {
        await call.connect(ticket.url, ticket.token);
        if (room !== call) return await call.disconnect();
        joining = false;
        busy = true;
        roomView.classList.add('vr-live');
        $('.vr-prep').hidden = true;
        $('.vr-controls').hidden = $('.vr-session').hidden = $('.vr-document').hidden = false;
        $('h1').textContent = 'Téléconsultation';
        renderCall();
        tick();
        for (const kind of ['mic', 'camera']) {
          if (!enabled[kind] || room !== call) continue;
          try {
            await setDevice(call, kind, true);
          } catch (error) {
            if (room === call) mediaError.textContent += deviceError(error, kind === 'mic' ? 'Micro' : 'Caméra') + ' ';
          }
        }
        if (room !== call) return;
        busy = false;
        renderCall();
      } catch {
        if (room === call) resetCall('Connexion à la salle impossible. Vérifiez votre réseau puis réessayez.');
      }
    }

    async function setDevice(call, kind, on) {
      const participant = call.localParticipant;
      const pub = kind === 'mic' ? await participant.setMicrophoneEnabled(on)
        : await participant.setCameraEnabled(on, { facingMode: 'user' });
      if (room !== call) pub?.track?.stop();
    }

    async function control(kind) {
      const call = room;
      if (!call || busy) return;
      const participant = call.localParticipant;
      busy = true;
      renderCall();
      mediaError.textContent = '';
      try {
        if (kind === 'flip') {
          const track = participant.getTrackPublication(sdk.Track.Source.Camera)?.track;
          const devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
          if (room !== call) return;
          if (!track || devices.length < 2) {
            mediaError.textContent = 'Aucune autre caméra détectée.';
            return;
          }
          const index = devices.findIndex(d => d.deviceId === track.mediaStreamTrack.getSettings().deviceId);
          await track.restartTrack({ deviceId: { exact: devices[(index + 1) % devices.length].deviceId } });
          if (room !== call) track.stop();
        } else {
          await setDevice(call, kind, kind === 'mic' ? !participant.isMicrophoneEnabled : !participant.isCameraEnabled);
        }
      } catch (error) {
        if (room === call) mediaError.textContent = deviceError(error, kind === 'mic' ? 'Micro' : 'Caméra');
      } finally {
        if (room === call) {
          busy = false;
          renderCall();
        }
      }
    }

    $('.vr-join').onclick = join;
    for (const kind of ['camera', 'mic', 'flip']) $(`.vr-${kind}`).onclick = () => control(kind);
    $('.vr-audio').onclick = async () => {
      try {
        await room.startAudio();
        if (audio.srcObject) await audio.play();
        $('.vr-listen').textContent = 'Son activé.';
      } catch {
        $('.vr-listen').textContent = 'Lecture bloquée. Vérifiez les réglages audio du navigateur.';
      }
    };
    $('.vr-leave').onclick = () => {
      cleanup();
      location.hash = back;
    };

    const input = $('.vr-document input');
    const upload = $('.vr-upload');
    const result = $('.vr-document p');
    upload.disabled = true;
    input.onchange = () => {
      const file = input.files[0];
      result.classList.add('err');
      result.textContent = !file ? '' : file.size > 8 * 1024 * 1024 ? 'Le fichier dépasse 8 Mo.'
        : !fileTypes.includes(file.type) ? 'Choisissez un PDF ou une image JPEG, PNG ou WebP.' : '';
      upload.disabled = !file || !!result.textContent;
    };
    upload.onclick = async () => {
      const file = input.files[0];
      if (!file || upload.disabled) return;
      input.disabled = upload.disabled = true;
      result.classList.remove('err');
      result.textContent = 'Envoi en cours…';
      try {
        await apiUpload(`${path}/documents`, file);
        input.value = '';
        result.textContent = 'Document envoyé.';
      } catch (error) {
        result.classList.add('err');
        result.textContent = error.message || 'Envoi impossible. Réessayez.';
      } finally {
        input.disabled = false;
        upload.disabled = !input.files.length;
      }
    };

    prepControls();
    applyState(initial);
    if (!stopped) clockTimer = setInterval(tick, 1000);
  }

  await load();
}
