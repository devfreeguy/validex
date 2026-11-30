import { BaseValidator } from './base.validator';
import { VALIDATORS_TOKEN } from './registry/validator.registry';
import { ValidatorsModule } from './validators.module';

type ValidatorClass = new (...args: unknown[]) => BaseValidator;

/** The classes the registry factory injects, read from the module itself. */
function registeredClasses(): ValidatorClass[] {
  const providers: Array<{ provide?: string; inject?: ValidatorClass[] }> =
    Reflect.getMetadata('providers', ValidatorsModule);
  return providers.find((p) => p.provide === VALIDATORS_TOKEN)!.inject!;
}

describe('registered validators', () => {
  const validators = registeredClasses().map((Validator) => new Validator());
  const entity = {
    domain: 'example.com',
    canonicalUrl: 'https://example.com',
    hostname: 'example.com',
    rawTarget: 'example.com',
  };

  it('registers 27 validators with unique ids', () => {
    expect(new Set(validators.map((v) => v.validatorId)).size).toBe(27);
  });

  it('marks only concordium_agent as optional', () => {
    expect(
      validators.filter((v) => v.optional).map((v) => v.validatorId),
    ).toEqual(['concordium_agent']);
  });

  it('adds no new fields to the results of required validators', () => {
    for (const validator of validators.filter((v) => !v.optional)) {
      for (const result of [
        validator.unavailable(entity, 'reason'),
        validator.error(entity, new Error('reason')),
      ]) {
        expect(result).not.toHaveProperty('optional');
        expect(result).not.toHaveProperty('cacheTtlSeconds');
      }
    }
  });
});
