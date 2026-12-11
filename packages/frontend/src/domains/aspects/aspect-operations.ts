/**
 * Frontend Aspects Domain Operations
 *
 * Provides domain-specific methods for Aspect operations in the frontend SDK.
 * Delegates to backend API for data retrieval.
 */

import { Qualification } from '@corpus-relica/sdk-protocol';
import { pathUid } from '@corpus-relica/sdk-protocol';
import type { Uid } from '@corpus-relica/sdk-protocol';

/**
 * Frontend aspect operations class
 *
 * Handles aspect-related operations by delegating to backend SDK.
 */
export class FrontendAspectOperations {
  constructor(
    private backendUrl: string,
    private getHeaders: () => HeadersInit,
    private authFetch?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
  ) {}

  /**
   * Get all valid qualifications for an aspect kind
   *
   * Qualifications are predefined values for qualified aspect kinds.
   * For example, "color" has qualifications like "red", "blue", "green".
   * Quantified aspect kinds (e.g., "mass") return an empty array.
   *
   * @param aspectKindUid - UID of the aspect kind to get qualifications for
   * @returns Array of Qualification objects (empty if quantified aspect)
   *
   * @example
   * ```typescript
   * // Qualified aspect (color)
   * const colors = await sdk.aspects.getQualificationsForKind(colorKindUid);
   * // [{ uid: '123', name: 'red' }, { uid: '456', name: 'blue' }, ...]
   *
   * // Quantified aspect (mass)
   * const massQualifications = await sdk.aspects.getQualificationsForKind(massKindUid);
   * // [] (empty - mass uses numeric values with UOMs)
   * ```
   */
  async getQualificationsForKind(aspectKindUid: Uid): Promise<Qualification[]> {
    const response = await (this.authFetch || fetch)(
      `${this.backendUrl}/aspects/kinds/${pathUid(aspectKindUid)}/qualifications`,
      { headers: this.getHeaders() }
    );

    if (!response.ok) {
      throw new Error(`Failed to get qualifications for aspect kind ${aspectKindUid}: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Check if an aspect kind uses qualifications vs quantification
   *
   * Returns true if the aspect kind has predefined qualifications (e.g., color),
   * false if it uses numeric values with units of measure (e.g., mass).
   *
   * @param aspectKindUid - UID of the aspect kind to check
   * @returns true if qualifications exist, false if quantified
   *
   * @example
   * ```typescript
   * const isColorQualified = await sdk.aspects.isQualifiedAspect(colorKindUid);
   * // true
   *
   * const isMassQualified = await sdk.aspects.isQualifiedAspect(massKindUid);
   * // false
   * ```
   */
  async isQualifiedAspect(aspectKindUid: Uid): Promise<boolean> {
    const qualifications = await this.getQualificationsForKind(aspectKindUid);
    return qualifications.length > 0;
  }
}
