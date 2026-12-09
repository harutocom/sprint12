# Sprint12

最小構成（v0.1）の12週間実行PWAアプリ。PC・スマホ両対応。

## 技術スタック
- Next.js (App Router) / TypeScript / React / Tailwind CSS
- Neon (PostgreSQL) / Drizzle ORM
- Vercel 想定 / PWA (`manifest.webmanifest`)

## セットアップ手順

1. 依存関係をインストール:
   ```bash
   npm install
   ```

2. `.env.example` をコピーして `.env.local` を作成し、Neon の接続文字列を設定:
   ```bash
   cp .env.example .env.local
   ```
   `.env.local` に `DATABASE_URL=...` を記載します。

3. DBスキーマを Neon に反映:
   ```bash
   npm run db:push
   ```

4. 開発サーバーを起動:
   ```bash
   npm run dev
   ```
   `http://localhost:3000` を開いてください。

## スクリプト
- `npm run dev`: 開発サーバー起動
- `npm run build`: 本番ビルド
- `npm run start`: 本番サーバー起動
- `npm run db:push`: Drizzle スキーマを DB へプッシュ
- `npm run db:generate`: Drizzle マイグレーション SQL を生成
