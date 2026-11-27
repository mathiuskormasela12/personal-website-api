import { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { Sequelize } from 'sequelize-typescript';
import { Profile } from '../profile/profile.entity';
import { Experience } from '../experience/experience.entity';
import { Hero } from '../hero/hero.entity';
import { experienceModelStub } from '../test/stubs';
import { AppModule } from '../app.module';
import { configureApp } from '../main';

const PORT = 9151;
const url = `http://127.0.0.1:${PORT}/api/v1/hello`;

describe('/api/v1/hello (integration)', () => {
	let app: INestApplication;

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
			.compile();
		app = configureApp(moduleRef.createNestApplication());
		await app.listen(PORT, '127.0.0.1');
	}, 30000);

	afterAll(async () => {
		await app.close();
	});

	it('GET is public and returns the hello world message', async () => {
		const response = await fetch(url);
		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({
			status: 200,
			success: true,
			message: 'Hello World!',
		});
	});
});
