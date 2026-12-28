import { describe, expect, it } from 'vitest';
import { problemMessage } from './request-problem';

describe('problemMessage', () => {
    it('says what to do when the request did not get through', () => {
        expect(problemMessage(null)).toContain('No connection');
        expect(problemMessage(413)).toContain('smaller file');
        expect(problemMessage(502)).toContain('not answering');
        expect(problemMessage(504)).toContain('not answering');
    });

    it('leaves the answers of the app itself alone', () => {
        for (const status of [403, 404, 419, 422, 429, 500, 501]) {
            expect(problemMessage(status)).toBeNull();
        }
    });
});
