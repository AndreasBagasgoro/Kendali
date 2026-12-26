import { afterAll } from 'vitest';
import { closeDb } from '../src/core/database/client';

afterAll(closeDb);
