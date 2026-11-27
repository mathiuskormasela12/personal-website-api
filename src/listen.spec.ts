// ========== Boot integration test: the server must listen on 0.0.0.0:<PORT>.
// The real Sequelize provider is overridden because there is no MySQL here.
process.env.PORT = '9147';
import { getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { configureApp, getListenTarget, setupSwagger } from './main';
import { AppModule } from './app.module';
import { Sequelize } from 'sequelize-typescript';
import { Profile } from './profile/profile.entity';
import { Experience } from './experience/experience.entity';
import { experienceModelStub } from './test/stubs';

const bootApp = async () => {
	const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
		.overrideProvider(Sequelize)
		.useValue({ define: jest.fn(), authenticate: jest.fn() })
		.overrideProvider(getModelToken(Profile))
		.useValue({ sync: jest.fn() })
		.overrideProvider(getModelToken(Experience))
		.useValue(experienceModelStub())
		.compile();

	const app = configureApp(moduleRef.createNestApplication());
	setupSwagger(app);
	return app;
};

describe('bootstrap (integration)', () => {
	const originalSwaggerEnabled = process.env.SWAGGER_ENABLED;
	const originalRegistrationEnabled = process.env.REGISTRATION_ENABLED;

	afterEach(() => {
		if (originalSwaggerEnabled === undefined) {
			delete process.env.SWAGGER_ENABLED;
		} else {
			process.env.SWAGGER_ENABLED = originalSwaggerEnabled;
		}
		if (originalRegistrationEnabled === undefined) {
			delete process.env.REGISTRATION_ENABLED;
		} else {
			process.env.REGISTRATION_ENABLED = originalRegistrationEnabled;
		}
	});

	it('listens on 0.0.0.0 at the PORT from the environment', async () => {
		process.env.SWAGGER_ENABLED = 'true';
		process.env.REGISTRATION_ENABLED = 'true';
		const app = await bootApp();
		const { port, host } = getListenTarget();
		await app.listen(port, host);

		const address = app.getHttpServer().address();
		expect(address).toMatchObject({ port: 9147, address: '0.0.0.0' });

		const response = await fetch('http://127.0.0.1:9147/');
		expect(response.status).toBeLessThan(500);

		// Swagger UI + OpenAPI document are served at /api-docs(/-json).
		const ui = await fetch('http://127.0.0.1:9147/api-docs');
		expect(ui.status).toBe(200);
		expect(await ui.text()).toContain('Swagger UI');

		// upgrade-insecure-requests must be absent: over plain HTTP on a LAN
		// origin it upgrades all subresources to https and whites the page out.
		const csp = ui.headers.get('content-security-policy') ?? '';
		expect(csp).not.toContain('upgrade-insecure-requests');

		const docsJson = await fetch('http://127.0.0.1:9147/api-docs-json');
		expect(docsJson.status).toBe(200);
		const spec = await docsJson.json();
		expect(spec.info.title).toBe('Personal Website API');
		expect(Object.keys(spec.paths)).toEqual(
			expect.arrayContaining([
				'/api/v1/auth/register',
				'/api/v1/auth/login',
				'/api/v1/projects',
			]),
		);

		// Validation errors must keep the API's {status, success, message} shape.
		const invalid = await fetch('http://127.0.0.1:9147/api/v1/auth/register', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				email: 'not-an-email',
				password: 'x',
				repeatPassword: 'x',
			}),
		});
		expect(invalid.status).toBe(400);
		expect(await invalid.json()).toMatchObject({
			status: 400,
			success: false,
		});

		await app.close();
	}, 30000);

	it('hides Swagger UI and the OpenAPI JSON when SWAGGER_ENABLED is not set', async () => {
		delete process.env.SWAGGER_ENABLED;
		const app = await bootApp();
		await app.listen(9152, '127.0.0.1');

		try {
			const ui = await fetch('http://127.0.0.1:9152/api-docs');
			expect(ui.status).toBe(404);
			expect(await ui.text()).not.toContain('Swagger UI');

			const docsJson = await fetch('http://127.0.0.1:9152/api-docs-json');
			expect(docsJson.status).toBe(404);

			const hello = await fetch('http://127.0.0.1:9152/api/v1/hello');
			expect(hello.status).toBe(200);
		} finally {
			await app.close();
		}
	}, 30000);

	it('getListenTarget falls back to 9000 without PORT', () => {
		const previous = process.env.PORT;
		delete process.env.PORT;
		try {
			expect(getListenTarget()).toEqual({ port: 9000, host: '0.0.0.0' });
		} finally {
			process.env.PORT = previous;
		}
	});
});
