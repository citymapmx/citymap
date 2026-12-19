import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { sb } from '../lib/supabase.js';
import { ensurePushAlertChannel } from '../lib/pushAlertChannel.js';
import { useAuthStore } from '../store/useAuthStore.js';
import { useUIStore } from '../store/useUIStore.js';

export function usePushNotifications() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    // Canal propio con el sonido de CityMap (Android 8+ manda el canal, no
    // el mensaje). Se crea en cada arranque: si ya existe no hace nada.
    ensurePushAlertChannel();

    // Al iniciar sesión: si el permiso ya está concedido se registra el
    // token (ahora sí hay sesión para guardarlo); si nunca se ha pedido,
    // se pide UNA sola vez por usuario en esta instalación. Si lo deniega,
    // no se insiste: queda Ajustes de notificaciones como vía manual.
    let lastUserId = null;
    const onSession = async (user) => {
      if (!user?.id || user.id === lastUserId) return;
      lastUserId = user.id;
      try {
        const result = await PushNotifications.checkPermissions();
        if (result.receive === 'granted') {
          PushNotifications.register();
          return;
        }
        if (result.receive !== 'prompt' && result.receive !== 'prompt-with-rationale') return;
        const askedKey = `cg_push_prompt_asked_${user.id}`;
        if (localStorage.getItem(askedKey)) return;
        localStorage.setItem(askedKey, '1');
        const requested = await PushNotifications.requestPermissions();
        if (requested.receive === 'granted') {
          PushNotifications.register();
        }
      } catch (err) {
        console.error('Push permission error:', err);
      }
    };
    onSession(useAuthStore.getState().user);
    const unsubAuth = useAuthStore.subscribe((state) => onSession(state.user));

    const regListener = PushNotifications.addListener('registration', async (token) => {
      // Siempre guardamos el token localmente, sin importar si hay sesión
      localStorage.setItem('cg_push_token', token.value);

      try {
        const u = useAuthStore.getState().user;
        if (!u?.id || !sb._token) return;

        // Registrar el token de forma segura en el backend
        await fetch(`https://citymap.mx/api/register-token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sb._token}` },
          body: JSON.stringify({ 
            token: token.value, 
            user_id: u.id,
            // iOS devuelve un token APNs crudo: sin platform el servidor
            // lo guarda como 'android' y FCM lo rechaza (y lo borra).
            platform: Capacitor.getPlatform(),
            city_slug: useUIStore.getState().activeCity // Guardamos la ciudad actual del usuario
          })
        });
      } catch (err) {
        console.error("Error saving token:", err);
      }
    });

    // Un fallo de registro (p. ej. sin aps-environment en el binario, o
    // el plugin sin enlazar) no debe ser silencioso: se registra en
    // consola para diagnosticarlo en vez de no generar nunca un token.
    const errListener = PushNotifications.addListener('registrationError', (error) => {
      console.error('Push registration error:', error?.error || error);
    });

    const recvListener = PushNotifications.addListener('pushNotificationReceived', (notification) => {
      useUIStore.getState().toast$(notification.title + ': ' + notification.body);
    });

    // Cuando el usuario TOCA la notificación (app en background o cerrada)
    const actionListener = PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
      const deepLink = action.notification?.data?.deepLink;
      if (deepLink) {
        try {
          const url = new URL(deepLink);
          if (url.protocol !== "https:" || !["citymap.mx", "www.citymap.mx", "citymap.world", "www.citymap.world"].includes(url.hostname)) return;
          // Forzamos la recarga de la URL para que el inicializador de la app procese el negocio
          // igual que como funcionan los Android App Links nativos
          window.location.href = url.pathname + url.search;
        } catch (e) {
          console.error('Deep link error:', e);
        }
      }
    });

    return () => {
      unsubAuth();
      regListener.then(listener => listener.remove());
      errListener.then(listener => listener.remove());
      recvListener.then(listener => listener.remove());
      actionListener.then(listener => listener.remove());
    };
  }, []);
}
