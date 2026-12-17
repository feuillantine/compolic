import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Command } from 'commander';
import {
  getAllWorks,
  getArtistById,
  getArtistIdByName,
  getRecording,
  type Recording,
  type RecordingRelation,
} from '@/utils/music-brainz';
import { convertRomajiToKatakana } from '@/utils/string';
import type { ComposerData, ComposerTrack } from '../types/composer-data';

const DATA_DIR = 'data';

const loadSavedData = async (
  artistId: string,
): Promise<{ fileArtistId: string; data: ComposerData } | undefined> => {
  const exactFile = path.join(DATA_DIR, `${artistId}.json`);
  let exactContent: string | undefined;
  try {
    exactContent = await fs.readFile(exactFile, 'utf-8');
  } catch {}
  if (exactContent) {
    return { fileArtistId: artistId, data: JSON.parse(exactContent) };
  }

  const entries = await fs.readdir(DATA_DIR);
  for (const entry of entries) {
    if (!entry.endsWith('.json') || entry === 'files.json') {
      continue;
    }
    const content = await fs.readFile(path.join(DATA_DIR, entry), 'utf-8');
    const data: ComposerData = JSON.parse(content);
    if (data.artistIds?.includes(artistId)) {
      return { fileArtistId: path.basename(entry, '.json'), data };
    }
  }
  return undefined;
};

export const getTracksCommand = new Command('get-tracks')
  .description('指定したアーティストの楽曲リストを取得します')
  .option('-a, --artist <artist>', 'アーティスト名')
  .option('--arid <arid>', 'アーティストID')
  .option('--update-missing', 'spotifyUrlが空の既存トラックを更新します')
  .action(async (options) => {
    // ------------------------------------------------------------
    // オプション相関チェック
    // ------------------------------------------------------------
    if (!options.arid && !options.artist) {
      throw new Error('`--artist`または`--arid`で作曲者を指定してください');
    } else if (options.arid && options.artist) {
      throw new Error('`--artist`と`--arid`はどちらかを指定してください');
    }

    // ------------------------------------------------------------
    // アーティスト（ID)の取得
    // ------------------------------------------------------------
    let artistId: string = options.arid;
    let artistName: string = options.artist;
    let artistSortName = '';
    if (artistId) {
      const artist = await getArtistById(artistId);
      artistName = artist.name;
      if (!artistName) {
        throw new Error(`アーティストIDが無効です: ${artistId}`);
      }
      console.log(`アーティストが見つかりました: ${artistName}`);
      if (artist.sortName) {
        artistSortName = convertRomajiToKatakana(artist.sortName);
      }
    } else if (artistName) {
      artistId = await getArtistIdByName(artistName);
      if (!artistId) {
        throw new Error(`アーティストが見つかりませんでした: ${artistId}`);
      }
      console.log(`アーティストIDが見つかりました: ${artistId}`);
      const artist = await getArtistById(artistId);
      if (artist.sortName) {
        artistSortName = convertRomajiToKatakana(artist.sortName);
      }
    }

    // ------------------------------------------------------------
    // 保存済トラックデータをロード
    // ------------------------------------------------------------
    const saved = await loadSavedData(artistId);
    const fileArtistId = saved?.fileArtistId ?? artistId;
    const savedTracksFile = path.join(DATA_DIR, `${fileArtistId}.json`);
    const parsedData: ComposerData = saved?.data ?? {
      name: artistName,
      sortName: artistSortName,
      tracks: [],
    };
    const savedTracks: ComposerTrack[] = parsedData.tracks;
    const targetArtistIds = [...new Set([fileArtistId, ...(parsedData.artistIds ?? []), artistId])];

    console.log(`${savedTracks.length}個のトラックが保存されています`);
    const savedTrackIds = new Set(savedTracks.map((r) => r.id));

    // ------------------------------------------------------------
    // アーティストの全Worksを取得
    // ------------------------------------------------------------
    const works = [];
    for (const targetArtistId of targetArtistIds) {
      const artistWorks = (await getAllWorks(targetArtistId))
        // composerとして参加しているWorksに限定する
        .filter((work) => {
          return work.relations.find(
            (relation) =>
              'artist' in relation &&
              relation.type === 'composer' &&
              relation.artist.id === targetArtistId,
          );
        });
      works.push(...artistWorks);
    }
    console.log(`${works.length}個のWorksが見つかりました`);

    // ------------------------------------------------------------
    // Workから標準バージョンのRecordingを取得し、詳細情報を取得して保存
    // ------------------------------------------------------------
    for (const work of works) {
      // 明確な標準の定義がないため、対象の可能性が高い性質を持つ候補が優先されるようにソート
      const relations = (
        work.relations?.filter(
          (relation) => 'recording' in relation && relation.recording && !relation.recording.video,
        ) as RecordingRelation[]
      )?.sort((a, b) => {
        // attributesの数が少ない方が先（オフボーカル、TVサイズ、ライブなど）
        const attributeCompare = a.attributes.length - b.attributes.length;
        if (attributeCompare !== 0) {
          return attributeCompare;
        }
        // 曲名が短い方が先（Instrumental, Remixなどを後置）
        const titleCompare = a.recording.title.length - b.recording.title.length;
        if (titleCompare !== 0) {
          return titleCompare;
        }
        // 再生時間が指定されているものが先
        if (a.recording.length !== null && b.recording.length === null) {
          return -1;
        }
        if (a.recording.length === null && b.recording.length !== null) {
          return 1;
        }
        return 0;
      });
      const recording = relations[0]?.recording;
      // Recordingが見つからない場合はスキップ
      if (!recording) {
        continue;
      }

      const recordingId = recording.id;
      // 保存済の楽曲であればオプション指定で分岐
      if (savedTrackIds.has(recordingId)) {
        // --update-missingオプションありの場合、spotifyUrlが空の場合のみ処理継続
        if (options.updateMissing) {
          const savedTrack = savedTracks.find((t) => t.id === recordingId);
          if (savedTrack?.spotifyUrl) {
            continue;
          }
        } else {
          continue;
        }
      }

      // ------------------------------------------------------------
      // Recordingの詳細情報を取得
      // ------------------------------------------------------------
      let recordDetail: Recording | undefined;
      try {
        recordDetail = await getRecording(recordingId);
      } catch (e) {
        console.log(e);
      }
      if (!recordDetail) {
        continue;
      }
      const title = recordDetail.title ?? '';
      const artist = recordDetail['artist-credit']?.[0]?.name ?? '';
      const releaseDate = recordDetail['first-release-date'] ?? '';

      // リリース日が当日以降のRecordingは保存対象外としてスキップ
      if (releaseDate) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const release = new Date(releaseDate);
        if (release >= today) {
          console.log(`リリース前のためスキップ： ${recording.title} (${releaseDate})`);
          continue;
        }
      }

      const isrc: string | undefined = recordDetail.isrcs?.[0];
      const spotifyUrl: string | undefined = (recordDetail.relations ?? [])
        .map((r) => r.url?.resource)
        .filter((u) => typeof u === 'string' && u.startsWith('https://open.spotify.com'))[0];

      // ------------------------------------------------------------
      // 取得した情報を保存リストに追加または更新
      // ------------------------------------------------------------
      const savedTrack = savedTracks.find((t) => t.id === recordingId);
      if (savedTrack) {
        if (spotifyUrl) {
          savedTrack.isrc = isrc ?? savedTrack.isrc;
          savedTrack.spotifyUrl = spotifyUrl;
          console.log(`更新： ${recording.title} (ISRC: ${isrc ?? '未取得'}, Spotify: '新規取得')`);
        }
      } else {
        savedTracks.push({
          id: recordingId,
          title,
          artist,
          isrc: isrc ?? '',
          releaseDate,
          spotifyUrl: spotifyUrl ?? '',
        });
        savedTrackIds.add(recordingId);
        console.log(`追加： ${recording.title}`);
      }
    }

    // ------------------------------------------------------------
    // JSONファイルを更新
    // ------------------------------------------------------------
    const output = { ...parsedData, tracks: savedTracks };
    await fs.writeFile(savedTracksFile, `${JSON.stringify(output, null, 2)}\n`, 'utf-8');
    console.log(`${parsedData.name || artistName}の楽曲取得が完了しました`);
  });
