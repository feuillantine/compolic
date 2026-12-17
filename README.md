# Compolic
MusicBrainzを組み合わせて、特定の作曲者の提供楽曲情報を収集し、  
一覧ページで閲覧するためのCLIツール＋GitHub Actionsワークフロー群です

## 主な特徴
- MusicBrainzからcomposerとして紐付くWorkを全取得し、代表Recordingを推定して保存
- Recording詳細からISRC/Spotify URLを取得
- 複数アーティスト一括取得、取得済作曲者の新規差分一括再取得コマンド搭載
- 取得データを閲覧するためのプレビュー用ページ

## ディレクトリ構成 (抜粋)
```
.github/             自動更新用ワークフロー
data/                収集した{artistId}.jsonを格納
preview/             プレビュー用ページ
src/commands/        各CLIサブコマンド
src/utils/           機能別ユーティリティ
```

## 必要要件
- Node.js26
- pnpm12.28.0（`package.json`の`devEngines.packageManager`で固定。npmでのインストールやスクリプト実行はできません）

## セットアップ（GitHub Actions）
GitHub Actionsで自動更新を利用する場合、以下のSecretsを設定する必要があります。

### 必須Secrets
1. **PAT_TOKEN**: Personal Access Token
   - 作成方法:
     - **Fine-grained tokens**: Settings → Developer settings → Personal access tokens → Fine-grained tokens
       - Repository access: Only select repositories（このリポジトリのみ選択）
       - Permissions:
         - Contents: Read and write
         - Metadata: Read-only（自動的に設定される）
         - Workflows: Read and write
   - 用途: 自動更新時にデプロイワークフローをトリガーするために使用
   - 注意: 通常のGITHUB_TOKENでは他のワークフローをトリガーできないため、PATが必要

楽曲データの自動更新はSpotifyの認証情報や`.env`を必要としません。

## セットアップ（ローカル）
1. 依存インストール
   ```bash
   pnpm install --frozen-lockfile
   ```

## 利用方法 (主要コマンド)
```
pnpm run start <command> [options]
```

| コマンド | 説明 | 主なオプション |
|----------|------|----------------|
| `get-tracks` | 単一アーティストの楽曲収集 | `--artist <name>` or `--arid <musicbrainz_id>` |
| `get-multiple-tracks` | 複数アーティスト一括収集 | `--artists "A,B,C"` |
| `update-tracks` | 既存`data/*.json`の全再取得 | なし |
| `generate-index` | `data/files.json`を生成 | なし |

Spotify URLはMusicBrainzのRecording関連から取得します。取得できない場合は空文字で保存し、Spotifyでの検索による補完は行いません。

### 例: アーティスト名で収集
```bash
pnpm run start get-tracks --artist "Example Artist"
```

### 例: MusicBrainzアーティストIDで収集
```bash
pnpm run start get-tracks --arid 12345678-abcd-ef01-2345-6789abcdef01
```

### 例: 複数アーティスト
```bash
pnpm run start get-multiple-tracks --artists "ArtistA,ArtistB"
```

## JSON フォーマット (例)

```json
{
  "name": "作曲者 名前",
  "sortName": "サッキョクシャナマエ",
  "tracks": [
    {
      "id": "12345678-abcd-ef01-2345-6789abcdef01",
      "title": "Song Title",
      "artist": "Example Artist",
      "isrc": "JPAB01234567",
      "releaseDate": "2024-03-01",
      "spotifyUrl": "https://open.spotify.com/track/xxxxx"
    }
  ]
}
```

同じ作曲者の別名義が別のMusicBrainzアーティストIDを持つ場合は、JSONに`artistIds`を追加し、取得対象のIDをすべて記載します。`artistIds`を省略した場合は、ファイル名のアーティストIDのみを取得します。

## ライセンス
MIT
