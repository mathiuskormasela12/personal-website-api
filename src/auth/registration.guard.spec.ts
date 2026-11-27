import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ResponseService } from 'src/response/response.service';
import { RegistrationGuard } from './registration.guard';

const buildGuard = (value: unknown) => {
	const configService = {
		get: jest.fn(() => value),
	} as unknown as ConfigService;
	return {
		guard: new RegistrationGuard(
			configService,
			new ResponseService(configService),
		),
		configService,
	};
};

const rejection = (value: unknown) => {
	try {
		buildGuard(value).guard.canActivate();
	} catch (err) {
		return err;
	}
	throw new Error('the guard did not reject');
};

describe('RegistrationGuard', () => {
	it('reads the REGISTRATION_ENABLED flag', () => {
		const { guard, configService } = buildGuard('true');
		guard.canActivate();
		expect(configService.get).toHaveBeenCalledWith('REGISTRATION_ENABLED');
	});

	it.each(['true', 'TRUE', true])(
		'lets the request through for %p',
		(value) => {
			expect(buildGuard(value).guard.canActivate()).toBe(true);
		},
	);

	it.each([undefined, '', 'false', false, 'yes'])(
		'blocks the request with 403 for %p',
		(value) => {
			const err = rejection(value);
			expect(err).toBeInstanceOf(HttpException);
			expect((err as HttpException).getStatus()).toBe(403);
			expect((err as HttpException).getResponse()).toEqual({
				status: 403,
				success: false,
				message: 'Registration is closed',
			});
		},
	);
});
