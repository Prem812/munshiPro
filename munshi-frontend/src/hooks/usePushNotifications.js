import { useState, useEffect } from 'react';
import api from '../api/axiosConfig';

export function usePushNotifications() {
  const [isSupported,  setIsSupported]  = useState(false);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isLoading,    setIsLoading]    = useState(false);
  const [error,        setError]        = useState(null);

  useEffect(() => {
    setIsSupported('Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window);
  }, []);

  const subscribe = async () => {
    if (!isSupported) return;
    setIsLoading(true);
    setError(null);

    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setError('Notification permission denied');
        return;
      }
      const { data: { publicKey } } = await api.get('/push/vapid-key');
      if (!publicKey) {
        setError('VAPID key not configured. Backend .env check karo.');
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly:      true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      await api.post('/push/subscribe', { subscription: subscription.toJSON() });
      setIsSubscribed(true);
    } catch (err) {
      setError(err.message || 'Subscription failed');
    } finally {
      setIsLoading(false);
    }
  };

  const testNotification = async () => {
    try {
      const { data } = await api.post('/push/test');
      return data;
    } catch (err) {
      throw new Error(err.response?.data?.message || 'Test failed');
    }
  };

  return { isSupported, isSubscribed, isLoading, error, subscribe, testNotification };
}

function urlBase64ToUint8Array(base64String) {
  const padding  = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64   = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData  = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}