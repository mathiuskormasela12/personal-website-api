import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { Sequelize } from 'sequelize-typescript';
import { Profile } from '../profile/profile.entity';
import { Experience } from '../experience/experience.entity';
import { Hero } from '../hero/hero.entity';
import { User } from './user.entity';
import { experienceModelStub } from '../test/stubs';
import { AppModule } from '../app.module';
import { configureApp } from '../main';

const PORT = 9154;
const url = `http://127.0.0.1:${PORT}/api/v1/user/password`;

const passwords = {
	password: 'NewSecret#123',
	repeatPassword: 'NewSecret#123',
};

const token = (payload: object) =>
	new JwtService().sign(payload, {
		secret: process.env.SECRET_KEY,
		expiresIn: '15m',
	});

const patch = (path: string, body: object) =>
	fetch(`${url}${path}`, {
		method: 'PATCH',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
	});

describe('/api/v1/user/password (integration)', () => {
	let app: INestApplication;
	const userModel = {
		findOne: jest.fn(),
		findByPk: jest.fn(),
		update: jest.fn(),
	};

	beforeAll(async () => {
		const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
			.overrideProvider(Sequelize)
			.useValue({ define: jest.fn(), authenticate: jest.fn() })
			.overrideProvider(getModelToken(Profile))
			.useValue({ sync: jest.fn() })
			.overrideProvider(getModelToken(Experience))
			.useValue(experienceModelStub())
			.overrideProvider(getModelToken(Hero))
			.useValue({ sync: jest.fn() })
			.overrideProvider(getModelToken(User))
			.useValue(userModel)
			.compile();
		app = configureApp(moduleRef.createNestApplication());
		await app.listen(PORT, '127.0.0.1');
	}, 30000);

	beforeEach(() => {
		userModel.findByPk.mockReset().mockResolvedValue({ id: 1 });
		userModel.update.mockReset().mockResolvedValue([1]);
	});

	afterAll(async () => {
		await app.close();
	});

	it('no longer has the old route that took the user id from the URL', async () => {
		const response = await patch('/1', passwords);
		expect(response.status).toBe(404);
		expect(userModel.update).not.toHaveBeenCalled();
	});

	it('rejects a reset without a token', async () => {
		const response = await patch('', passwords);
		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({
			status: 400,
			success: false,
		});
		expect(userModel.update).not.toHaveBeenCalled();
	});

	it('rejects a reset with a bad token', async () => {
		const response = await patch('', { ...passwords, token: 'garbage' });
		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({
			status: 400,
			success: false,
			message: 'The reset link is invalid or has expired',
		});
		expect(userModel.findByPk).not.toHaveBeenCalled();
		expect(userModel.update).not.toHaveBeenCalled();
	});

	it('rejects a token that was not made for a password reset', async () => {
		const response = await patch('', { ...passwords, token: token({ id: 1 }) });
		expect(response.status).toBe(400);
		expect(userModel.update).not.toHaveBeenCalled();
	});

	it('changes the password of the user in the token', async () => {
		userModel.findByPk.mockResolvedValue({ id: 7 });
		const response = await patch('', {
			...passwords,
			token: token({ id: 7, purpose: 'password-reset' }),
		});
		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			success: true,
			message: 'The password has been updated',
		});
		expect(userModel.findByPk).toHaveBeenCalledWith(7);
		expect(userModel.update).toHaveBeenCalledWith(
			{ password: expect.stringMatching(/^\$2[aby]\$/) },
			{ where: { id: 7 } },
		);
	});
});
