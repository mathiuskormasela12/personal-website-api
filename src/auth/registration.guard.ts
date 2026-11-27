import { CanActivate, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isEnvFlagEnabled } from 'src/config/env.flags';
import { ResponseService } from 'src/response/response.service';

@Injectable()
export class RegistrationGuard implements CanActivate {
	constructor(
		private readonly configService: ConfigService,
		private readonly responseService: ResponseService,
	) {}

	public canActivate(): boolean {
		if (isEnvFlagEnabled(this.configService.get('REGISTRATION_ENABLED'))) {
			return true;
		}

		throw this.responseService.response({
			status: HttpStatus.FORBIDDEN,
			success: false,
			message: 'Registration is closed',
		});
	}
}
