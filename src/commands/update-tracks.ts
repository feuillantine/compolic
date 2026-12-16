import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Command } from 'commander';
import { getTracksCommand } from './get-tracks';

export const updateTracksCommand = new Command('update-tracks')
  .description('全作曲者の楽曲リストを再取得します')
  .option('--update-missing', 'spotifyUrlが空の既存トラックを更新します')
  .action(async (options) => {
    const DATA_DIR = 'data';

    const files = (await fs.readdir(DATA_DIR)).filter((file) => file.endsWith('.json'));
    for (const file of files) {
      const artistId = path.basename(file, '.json');
      try {
        const args = ['--arid', artistId];
        if (options.updateMissing) {
          args.push('--update-missing');
        }
        await getTracksCommand.parseAsync(args, { from: 'user' });
      } catch (e) {
        console.error(`楽曲取得に失敗しました（ID: ${artistId}）:`, e);
      }
    }
  });
