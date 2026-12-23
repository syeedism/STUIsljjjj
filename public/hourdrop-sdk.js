/**
 * HourDrop Studio — Universal Drop-In Embed SDK
 * Load on any mother casino website:
 *   <script src="https://your-hourdrop-service.onrender.com/hourdrop-sdk.js"></script>
 *
 * Mount any game (slots, keno, snakes, ludo, multi-table poker & MTT):
 *   const instance = window.HourDropSDK.mount({
 *     container: '#game-root',
 *     baseUrl: 'https://your-hourdrop-service.onrender.com',
 *     game: 'poker-arena',
 *     token: '<session-token-from-POST-/api/v1/session/launch>',
 *     autostart: true,
 *     onBalanceUpdate: ({ balance, delta }) => { ... },
 *     onRoundSettled: (round) => { ... },
 *     onReady: (info) => { ... },
 *   });
 */
(function (global) {
  'use strict';

  function mount(options) {
    if (!options || !options.container) {
      throw new Error('HourDropSDK.mount requires a container selector or DOM element.');
    }
    var target =
      typeof options.container === 'string'
        ? document.querySelector(options.container)
        : options.container;
    if (!target) {
      throw new Error('HourDropSDK container element not found.');
    }

    var rawBase = (options.baseUrl || '').replace(/\/+$/, '');
    if (!rawBase) {
      // Infer origin from the script tag itself when omitted
      var scripts = document.getElementsByTagName('script');
      for (var i = scripts.length - 1; i >= 0; i--) {
        if (scripts[i].src && scripts[i].src.indexOf('hourdrop-sdk.js') !== -1) {
          rawBase = new URL(scripts[i].src).origin;
          break;
        }
      }
    }
    if (!rawBase) {
      throw new Error('HourDropSDK.mount requires baseUrl.');
    }

    var allowedOrigin = new URL(rawBase).origin;
    var url = new URL(rawBase + '/');
    if (options.game) url.searchParams.set('game', String(options.game));
    if (options.token) url.searchParams.set('token', String(options.token));
    if (options.currency) url.searchParams.set('currency', String(options.currency));
    if (options.room) url.searchParams.set('room', String(options.room));
    if (options.autostart !== false) url.searchParams.set('autostart', '1');
    if (options.admin === true) url.searchParams.set('admin', '1');

    var iframe = document.createElement('iframe');
    iframe.src = url.toString();
    iframe.allow = 'autoplay; fullscreen; clipboard-write';
    iframe.style.width = options.width || '100%';
    iframe.style.height = options.height || '100%';
    iframe.style.minHeight = options.minHeight || '640px';
    iframe.style.border = '0';
    iframe.style.display = 'block';
    iframe.setAttribute('title', 'HourDrop Studio Game');

    target.innerHTML = '';
    target.appendChild(iframe);

    function handleMessage(event) {
      if (event.origin !== allowedOrigin) return;
      var data = event.data;
      if (!data || data.source !== 'hourdrop-studio-slots') return;
      if (data.type === 'HOURDROP_READY' && typeof options.onReady === 'function') {
        options.onReady(data.payload);
      } else if (data.type === 'HOURDROP_BALANCE_UPDATE' && typeof options.onBalanceUpdate === 'function') {
        options.onBalanceUpdate(data.payload);
      } else if (data.type === 'HOURDROP_SPIN_RESULT' && typeof options.onRoundSettled === 'function') {
        options.onRoundSettled(data.payload);
      } else if (data.type === 'HOURDROP_GAME_SELECTED' && typeof options.onGameSelected === 'function') {
        options.onGameSelected(data.payload);
      }
    }

    window.addEventListener('message', handleMessage);

    return {
      iframe: iframe,
      setGame: function (gameId) {
        var next = new URL(rawBase + '/');
        next.searchParams.set('game', String(gameId));
        next.searchParams.set('autostart', '1');
        iframe.src = next.toString();
      },
      destroy: function () {
        window.removeEventListener('message', handleMessage);
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      },
    };
  }

  global.HourDropSDK = {
    version: '1.0.0',
    mount: mount,
  };
})(typeof window !== 'undefined' ? window : this);
