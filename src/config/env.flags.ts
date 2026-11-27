export function isEnvFlagEnabled(value: unknown): boolean {
	return (
		String(value ?? '')
			.trim()
			.toLowerCase() === 'true'
	);
}
