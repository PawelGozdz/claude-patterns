// Tylko do pomiaru Strykera w klonie (TASK-ORC-FIRSTPASS-001): bazowa konfiguracja projektu z include zawężonym do kontekstu mentions.
// Bez tego początkowy przebieg odpala cały zestaw jednostkowy projektu i pada na niezwiązanym teście rejestru endpointów.
import base from './vitest.config';

export default { ...base, test: { ...base.test, include: ['src/contexts/mentions/**/*.spec.ts'] } };
