import { Queue } from 'bullmq';
import { AudioJob } from './whatsapp.types';
export declare const audioQueue: Queue<AudioJob, any, string, AudioJob, any, string>;
export declare function encolarAudio(job: AudioJob): Promise<void>;
//# sourceMappingURL=audio.queue.d.ts.map