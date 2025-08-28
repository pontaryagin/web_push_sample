// メッセージ一覧を更新
async function updateThreads() {
    try {
        const res = await fetch('/threads');
        const threads = await res.json();
        const ul = document.getElementById('threads');
        ul.innerHTML = '';
        threads.forEach(t => {
            const li = document.createElement('li');
            li.textContent = `${t.name}: ${t.content} (${new Date(t.date).toLocaleString()})`;
            ul.appendChild(li);
        });
    } catch (error) {
        console.error('スレッド取得エラー:', error);
    }
}

// Base64文字列をUint8Arrayに変換
function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
        .replace(/-/g, '+')
        .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

// 通知状態を表示
function updateNotificationStatus(message, type = 'warning') {
    const status = document.getElementById('notification-status');
    status.textContent = message;
    status.className = 'notification-status ' + type;
}

// 通知の初期状態を確認
async function checkInitialNotificationState() {
    try {
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
            updateNotificationStatus('このブラウザはPush通知に対応していません', 'error');
            document.getElementById('enableNotifications').disabled = true;
            return;
        }

        const registration = await navigator.serviceWorker.getRegistration();
        if (registration) {
            const subscription = await registration.pushManager.getSubscription();
            if (subscription) {
                updateNotificationStatus('Push通知: 有効', 'success');
                document.getElementById('enableNotifications').disabled = true;
                return;
            }
        }

        updateNotificationStatus('Push通知: 無効', 'warning');
    } catch (error) {
        console.error('通知状態の確認エラー:', error);
        updateNotificationStatus('Push通知: 確認エラー', 'error');
    }
}

// Push通知を設定
async function setupPushNotification() {
    const button = document.getElementById('enableNotifications');
    button.disabled = true;

    try {
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
            throw new Error('このブラウザはPush通知をサポートしていません');
        }

        updateNotificationStatus('Push通知: 設定中...', 'warning');

        // 通知の許可を要求
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
            throw new Error('通知が許可されませんでした');
        }

        // Service Workerを登録
        const registration = await navigator.serviceWorker.register('/sw.js');
        console.log('Service Worker登録完了');

        // VAPID公開鍵を取得
        const response = await fetch('/subscription-status');
        const { vapidPublicKey } = await response.json();

        // 既存の購読を確認
        const existingSubscription = await registration.pushManager.getSubscription();
        if (existingSubscription) {
            console.log('既存の購読を解除します');
            await existingSubscription.unsubscribe();
        }

        // Push通知を購読
        const subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
        });

        // サーバーに購読情報を送信
        const result = await fetch('/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(subscription)
        }).then(res => res.json());

        console.log('Push通知の設定完了:', result);
        updateNotificationStatus('Push通知: 有効', 'success');

    } catch (error) {
        console.error('Push通知の設定エラー:', error);
        updateNotificationStatus('Push通知: ' + error.message, 'error');
        button.disabled = false;
    }
}

// フォームの送信をハンドル
async function handleSubmit(e) {
    e.preventDefault();
    const name = document.getElementById('name').value;
    const content = document.getElementById('content').value;
    
    try {
        const response = await fetch('/threads', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, content })
        });
        const result = await response.json();
        console.log('投稿完了:', result);
        
        // 入力フィールドをクリア
        document.getElementById('content').value = '';
        
        // スレッド一覧を更新
        updateThreads();
    } catch (error) {
        console.error('投稿エラー:', error);
    }
}

// イベントリスナーの設定
document.getElementById('postForm').addEventListener('submit', handleSubmit);
document.getElementById('enableNotifications').addEventListener('click', setupPushNotification);

// Service Worker からのメッセージを受け取る (例: pushsubscriptionchange の通知)
navigator.serviceWorker && navigator.serviceWorker.addEventListener && navigator.serviceWorker.addEventListener('message', (event) => {
    try {
        const data = event.data || {};
        if (data.action === 'pushsubscriptionchange') {
            console.log('Service Worker requested re-subscribe');
            // ユーザーに明示的な操作が必要な場合は UI を通すか、直接再購読を試みる
            setupPushNotification();
        }
    } catch (e) {
        console.error('SW message handling error', e);
    }
});

// 初期化
updateThreads();
checkInitialNotificationState();
// 定期的に更新
setInterval(updateThreads, 5000);
