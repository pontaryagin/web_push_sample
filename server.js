const express = require('express');
const webpush = require('web-push');
const bodyParser = require('body-parser');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 8080;

// 静的ファイルの提供
app.use(express.static(path.join(__dirname, 'public')));
app.use(bodyParser.json());

// メモリ内データストア
let threads = [];

// subscriptions を Map(endpoint -> subscription) に変更して永続化しやすくする
const SUB_FILE = path.join(__dirname, 'subscriptions.json');
const VAPID_FILE = path.join(__dirname, 'vapid.json');
let subscriptions = new Map();

// VAPID鍵をファイルから読み込み、なければ生成して保存する
let vapidKeys;
if (fs.existsSync(VAPID_FILE)) {
    try {
        vapidKeys = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8'));
        console.log('Loaded VAPID keys from file');
    } catch (e) {
        console.error('Failed to read vapid file, generating new keys', e);
        vapidKeys = webpush.generateVAPIDKeys();
        fs.writeFileSync(VAPID_FILE, JSON.stringify(vapidKeys, null, 2));
        console.log('VAPID keys generated and saved');
    }
} else {
    vapidKeys = webpush.generateVAPIDKeys();
    fs.writeFileSync(VAPID_FILE, JSON.stringify(vapidKeys, null, 2));
    console.log('VAPID keys generated and saved');
}

// Web Push の設定
webpush.setVapidDetails(
    'mailto:example@yourdomain.org',
    vapidKeys.publicKey,
    vapidKeys.privateKey
);

// 既存の購読をファイルからロード
if (fs.existsSync(SUB_FILE)) {
    try {
        const arr = JSON.parse(fs.readFileSync(SUB_FILE, 'utf8'));
        if (Array.isArray(arr)) {
            arr.forEach(sub => {
                if (sub && sub.endpoint) subscriptions.set(sub.endpoint, sub);
            });
            console.log('Loaded', subscriptions.size, 'subscriptions from file');
        }
    } catch (e) {
        console.error('Failed to read subscriptions file:', e);
    }
}

// 投稿一覧の取得
app.get('/threads', (req, res) => {
    res.json(threads);
});

// 新規投稿
app.post('/threads', async (req, res) => {
    const { name, content } = req.body;
    const thread = {
        id: Date.now(),
        name,
        content,
        date: new Date()
    };
    threads.push(thread);

    // Push通知の送信
    console.log(`Push通知送信開始 (${subscriptions.size}件の購読者へ)`);
    const sendPromises = Array.from(subscriptions.values()).map(subscription =>
        webpush.sendNotification(subscription, JSON.stringify(thread))
            .catch(error => {
                if (error && error.statusCode === 410) {
                    console.log('購読が無効になっているため削除:', subscription.endpoint);
                    subscriptions.delete(subscription.endpoint);
                    // persist removal
                    try { fs.writeFileSync(SUB_FILE, JSON.stringify(Array.from(subscriptions.values()), null, 2)); } catch (e) { console.error('Failed to update subscriptions file', e); }
                } else {
                    console.error('通知送信失敗:', error && error.message ? error.message : error);
                }
                return null;
            })
    );

    try {
        await Promise.all(sendPromises);
        console.log('全ての通知送信完了');
        res.json({ 
            success: true,
            subscribersCount: subscriptions.size,
            thread
        });
    } catch (error) {
        console.error('通知送信エラー:', error);
        res.json({ 
            success: true,
            error: '一部の通知送信に失敗しました',
            subscribersCount: subscriptions.size,
            thread
        });
    }
});

// Push通知の購読
app.post('/subscribe', (req, res) => {
    const subscription = req.body;
    console.log('新しい購読リクエスト:', subscription.endpoint);
    // 重複チェック（Map を使用）
    const exists = subscriptions.has(subscription.endpoint);
    if (!exists) {
        subscriptions.set(subscription.endpoint, subscription);
        // 永続化
        try {
            fs.writeFileSync(SUB_FILE, JSON.stringify(Array.from(subscriptions.values()), null, 2));
            console.log('Subscriptions file updated');
        } catch (e) {
            console.error('Failed to write subscriptions file:', e);
        }
        console.log('新しい購読を追加しました。現在の購読者数:', subscriptions.size);
    }

    res.json({
        success: true,
        isNewSubscription: !exists,
        subscribersCount: subscriptions.size
    });
});

// デバッグ用: 購読一覧を取得
app.get('/debug/subscriptions', (req, res) => {
    res.json({ count: subscriptions.size, subscriptions: Array.from(subscriptions.values()) });
});

// VAPID公開鍵の取得
app.get('/vapid-public-key', (req, res) => {
    res.json({ key: vapidKeys.publicKey });
});

// 購読状態の確認
app.get('/subscription-status', (req, res) => {
    res.json({
        subscribersCount: subscriptions.size,
        vapidPublicKey: vapidKeys.publicKey
    });
});

// サーバー起動
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
