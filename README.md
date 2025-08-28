# web_notify

簡単な掲示板 (Node.js + Express) と Web Push のサンプルです。

機能:
- 名前・内容を送信してスレッドに投稿
- 投稿があるとサーバーが Web Push で購読者へ通知を送信
- Service Worker によりブラウザが閉じていても通知を表示

セットアップと実行:

1. 依存関係をインストール

```bash
npm install
```

2. サーバーを起動

```bash
npm start
```

3. ブラウザで http://localhost:8080 を開く

使い方:
- 「Push通知を有効にする」をクリックして通知を許可・登録
- フォームで名前とメッセージを投稿すると、サーバーが登録済み購読者へプッシュ通知を送信します

注意:
- 開発時は localhost で問題なく動作しますが、実機や HTTPS 下での利用を想定する場合は
  サイトを HTTPS で提供する必要があります（Service Worker と Push は HTTPS を要求します）。
- ブラウザ側で通知を拒否した場合は通知が届きません。

テストのコツ:
- 通知を受け取るために Chrome のウィンドウを閉じても、バックグラウンドで実行されている
  Chrome プロセスがあれば通知は届きます（OS や設定に依存します）。
- ブラウザの DevTools -> Application -> Service Workers で `sw.js` が登録されていることを確認できます。
