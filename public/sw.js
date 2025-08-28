// Service Worker: handle push events and notification clicks
self.addEventListener('push', function(event) {
  let data = {};
  try {
    if (event.data) data = event.data.json();
  } catch (e) {
    // fallback if payload is plain text
    data = { title: '新着メッセージ', content: event.data ? event.data.text() : '' };
  }

  const title = data.name ? `${data.name} さんからの新着メッセージ` : (data.title || '新着メッセージ');
  const options = {
    body: data.content || '新しいメッセージがあります',
    icon: '/icon.png',
    badge: '/icon.png',
    tag: 'thread-notification',
    data: {
      url: '/' // 開く URL
    }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  const urlToOpen = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
      for (let client of windowClients) {
        // 既存タブが見つかればフォーカス
        if (client.url === urlToOpen && 'focus' in client) {
          return client.focus();
        }
      }
      // 新しいタブを開く
      if (clients.openWindow) return clients.openWindow(urlToOpen);
    })
  );
});

// optional: handle subscription changes (best-effort for some browsers)
self.addEventListener('pushsubscriptionchange', function(event) {
  // ベストエフォート: サービスワーカー単独では再購読できない場合があるため
  // クライアントに通知して再購読を行わせるのが一般的です。
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(windowClients) {
      for (let client of windowClients) {
        // 再購読の必要があることをクライアントに送る
        client.postMessage({ action: 'pushsubscriptionchange' });
      }
    })
  );
});
