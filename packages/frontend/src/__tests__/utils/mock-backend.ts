/**
 * Mock backend for the behavior suites
 *
 * Stands in for the SDK's `executeCommand`. Its answers are typed by the
 * protocol's `CommandResultData` (#193), so a mock can't answer a shape the
 * backend doesn't. An unmocked command answers `undefined`.
 */

import { CommandResultData, EntityCommand, EntityCommandType } from '@corpus-relica/sdk-protocol';
import { RelicaFrontendSDK } from '../../core/frontend-sdk';

type Key = EntityCommandType | 'default';

export class MockBackendConnection {
  private responses = new Map<EntityCommandType, unknown>();
  private errors = new Map<Key, Error>();
  private delays = new Map<Key, number>();
  public sentCommands: EntityCommand[] = [];

  /** Replace `sdk.executeCommand` with this mock */
  attachTo(sdk: RelicaFrontendSDK): void {
    sdk.executeCommand = (command) => this.executeCommand(command);
  }

  mockResponse<T extends EntityCommandType>(data: CommandResultData[T], commandType: T): void {
    this.responses.set(commandType, data);
  }

  mockError(message: string, commandType?: EntityCommandType): void {
    this.errors.set(commandType ?? 'default', new Error(message));
  }

  delayResponse(ms: number, commandType?: EntityCommandType): void {
    this.delays.set(commandType ?? 'default', ms);
  }

  async executeCommand<T extends EntityCommandType>(command: EntityCommand<T>): Promise<CommandResultData[T]> {
    this.sentCommands.push(command as EntityCommand);

    const key = command.type;
    const delay = this.delays.get(key) || this.delays.get('default') || 0;
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }

    const error = this.errors.get(key) || this.errors.get('default');
    if (error) {
      throw error;
    }

    return this.responses.get(key) as CommandResultData[T];
  }

  reset(): void {
    this.responses.clear();
    this.errors.clear();
    this.delays.clear();
    this.sentCommands = [];
  }
}
