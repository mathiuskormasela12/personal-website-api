import { isEnvFlagEnabled } from './env.flags';

describe('isEnvFlagEnabled', () => {
	it.each(['true', 'TRUE', 'True', ' true ', true])('is on for %p', (value) => {
		expect(isEnvFlagEnabled(value)).toBe(true);
	});

	it.each([
		undefined,
		null,
		'',
		'false',
		'FALSE',
		'0',
		'1',
		'yes',
		'on',
		false,
	])('is off for %p', (value) => {
		expect(isEnvFlagEnabled(value)).toBe(false);
	});
});
