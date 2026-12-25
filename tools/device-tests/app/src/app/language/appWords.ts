import ar from '../../words/ar.json';
import en from '../../words/en.json';
import { folderWords } from './folderWords';

/** The app's own words and the words the shared parts use (`src/words/`). */
export const appWords = folderWords(en, { ar });
