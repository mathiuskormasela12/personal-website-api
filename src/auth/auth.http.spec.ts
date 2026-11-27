import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import { Sequelize } from 'sequelize-typescript';
import { Profile } from '../profile/profile.entity';
import { Experience } from '../experience/experience.entity';
import { Hero } from '../hero/hero.entity';
import { User } from '../user/user.entity';
import { experienceModelStub } from '../test/stubs';
import { AppModule } from '../app.module';
import { configureApp } from '../main';

const PORT = 9153;
const base = `http://127.0.0.1:${PORT}/api/v1/auth`;

const account = {
	email: 'me@example.com',
	password: 'Secret#123',
	repeatPassword: 'Secret#123',
};

const post = (path: string, body: object) =>
	fetch(`${base}/${path}`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
	});

describe('/api/v1/auth (integration)', () => {
	let app: INestApplication;
	const original = process.env.REGISTRATION_ENABLED;
	const userModel = {
		findOne: jest.fn(),
		create: jest.fn(),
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
		userModel.findOne.mockReset().mockResolvedValue(null);
		userModel.create.mockReset().mockResolvedValue({});
	});

	afterEach(() => {
		if (original === undefined) {
			delete process.env.REGISTRATION_ENABLED;
		} else {
			process.env.REGISTRATION_ENABLED = original;
		}
	});

	afterAll(async () => {
		await app.close();
	});

	it('closes registration when REGISTRATION_ENABLED is not set', async () => {
		delete process.env.REGISTRATION_ENABLED;
		const response = await post('register', account);
		expect(response.status).toBe(403);
		expect(await response.json()).toEqual({
			status: 403,
			success: false,
			message: 'Registration is closed',
		});
		expect(userModel.findOne).not.toHaveBeenCalled();
		expect(userModel.create).not.toHaveBeenCalled();
	});

	it('closes registration before the body is checked', async () => {
		delete process.env.REGISTRATION_ENABLED;
		const response = await post('register', { email: 'not-an-email' });
		expect(response.status).toBe(403);
		expect(await response.json()).toMatchObject({
			message: 'Registration is closed',
		});
	});

	it('closes registration when REGISTRATION_ENABLED is false', async () => {
		process.env.REGISTRATION_ENABLED = 'false';
		const response = await post('register', account);
		expect(response.status).toBe(403);
		expect(userModel.create).not.toHaveBeenCalled();
	});

	it('registers like before when REGISTRATION_ENABLED is true', async () => {
		process.env.REGISTRATION_ENABLED = 'true';
		const response = await post('register', account);
		expect(response.status).toBe(201);
		expect(await response.json()).toMatchObject({
			success: true,
			message: 'Register Successfully',
		});
		expect(userModel.create).toHaveBeenCalledWith(
			expect.objectContaining({ email: account.email }),
		);
	});

	it('still lets an existing user log in while registration is closed', async () => {
		delete process.env.REGISTRATION_ENABLED;
		userModel.findOne.mockResolvedValue({
			id: 1,
			email: account.email,
			password: await bcrypt.hash(account.password, 4),
		});
		const response = await post('login', {
			email: account.email,
			password: account.password,
		});
		expect(response.status).toBe(200);
		expect((await response.json()).results).toEqual({
			accessToken: expect.any(String),
			refreshToken: expect.any(String),
		});
	});
});
