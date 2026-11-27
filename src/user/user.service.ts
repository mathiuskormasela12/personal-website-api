// ========== User Service
// import all modules
import { Body, HttpStatus, Injectable, Request } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import * as bcrypt from 'bcryptjs';
import { NodemailerService } from 'src/nodemailer/nodemailer.service';
import { ResponseService } from 'src/response/response.service';
import { UploadService } from 'src/upload/upload.service';
import { ForgotPasswordDto, ResetPasswordDto } from './dto';
import { User } from './user.entity';
import { JwtService } from '@nestjs/jwt';

const PASSWORD_RESET_PURPOSE = 'password-reset';

@Injectable()
export class UserService {
	constructor(
		private readonly responseService: ResponseService,
		private readonly uploadService: UploadService,
		private readonly nodemailerService: NodemailerService,
		private readonly configService: ConfigService,
		private readonly jwtService: JwtService,
		@InjectModel(User)
		private readonly usersRepository: typeof User,
	) {}

	public async forgotPassword(
		@Request() req: Request,
		@Body() dto: ForgotPasswordDto,
	) {
		try {
			const isExists = await this.usersRepository.findOne({
				where: { email: dto.email },
			});

			if (!isExists) {
				throw this.responseService.responseGenerator(
					req,
					HttpStatus.BAD_REQUEST,
					false,
					'The email does not exist',
				);
			}

			const token = this.jwtService.sign(
				{ id: isExists.id, purpose: PASSWORD_RESET_PURPOSE },
				{ secret: this.configService.get('SECRET_KEY'), expiresIn: '15m' },
			);
			const link = `${this.configService.get(
				'WEB_HOSTNAME',
			)}/forgot?token=${token}`;

			try {
				await this.nodemailerService.sendEmail(
					dto.email,
					this.configService.get('EMAIL'),
					link,
				);

				throw this.responseService.responseGenerator(
					req,
					HttpStatus.OK,
					true,
					'The reset password link has been sent',
				);
			} catch (err) {
				if (err instanceof Error) {
					throw this.responseService.responseGenerator(
						req,
						HttpStatus.BAD_REQUEST,
						false,
						err.message,
					);
				} else {
					throw err;
				}
			}
		} catch (err) {
			if (err instanceof Error) {
				throw this.responseService.response({
					status: HttpStatus.BAD_REQUEST,
					success: false,
					message: err.message,
				});
			} else {
				throw this.responseService.response(err);
			}
		}
	}

	public async resetPassword(
		@Request() req: Request,
		@Body() dto: ResetPasswordDto,
	) {
		try {
			const id = this.getUserIdFromResetToken(dto.token);

			if (id === null) {
				throw this.responseService.responseGenerator(
					req,
					HttpStatus.BAD_REQUEST,
					false,
					'The reset link is invalid or has expired',
				);
			}

			const user = await this.usersRepository.findByPk(id);

			if (!user) {
				throw this.responseService.responseGenerator(
					req,
					HttpStatus.BAD_REQUEST,
					false,
					'The account is not found',
				);
			}

			if (dto.password !== dto.repeatPassword) {
				throw this.responseService.responseGenerator(
					req,
					HttpStatus.BAD_REQUEST,
					false,
					'The password and the repeat password do not match',
				);
			}

			try {
				const hashed: string = await bcrypt.hash(dto.password, 8);

				try {
					await this.usersRepository.update(
						{ password: hashed },
						{ where: { id: user.id } },
					);

					throw this.responseService.responseGenerator(
						req,
						HttpStatus.OK,
						true,
						'The password has been updated',
					);
				} catch (err) {
					if (err instanceof Error) {
						throw this.responseService.responseGenerator(
							req,
							HttpStatus.BAD_REQUEST,
							false,
							err.message,
						);
					} else {
						throw err;
					}
				}
			} catch (err) {
				if (err instanceof Error) {
					throw this.responseService.responseGenerator(
						req,
						HttpStatus.BAD_REQUEST,
						false,
						err.message,
					);
				} else {
					throw err;
				}
			}
		} catch (err) {
			if (err instanceof Error) {
				throw this.responseService.response({
					status: HttpStatus.BAD_REQUEST,
					success: false,
					message: err.message,
				});
			} else {
				throw this.responseService.response(err);
			}
		}
	}

	private getUserIdFromResetToken(token: string): number | null {
		try {
			const { id, purpose } = this.jwtService.verify<{
				id?: unknown;
				purpose?: unknown;
			}>(token, { secret: this.configService.get('SECRET_KEY') });

			return purpose === PASSWORD_RESET_PURPOSE && Number.isInteger(id)
				? Number(id)
				: null;
		} catch {
			return null;
		}
	}
}
