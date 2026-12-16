import { Command } from 'commander';
import { generateIndexCommand } from './commands/generate-index';
import { getMultipleTracksCommand } from './commands/get-multiple-tracks';
import { getTracksCommand } from './commands/get-tracks';
import { updateTracksCommand } from './commands/update-tracks';

const program = new Command();

program
  .name('Compolic CLI')
  .version('1.0.0')
  .addCommand(getTracksCommand)
  .addCommand(updateTracksCommand)
  .addCommand(getMultipleTracksCommand)
  .addCommand(generateIndexCommand);

program.parse();
