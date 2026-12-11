import { Fact, FactBatchResult } from '../types';

describe('Fact Type', () => {
  it('should create valid classification fact', () => {
    const fact: Fact = {
      lh_object_uid: '123',
      rel_type_uid: '1225',
      rh_object_uid: '456',
      effective_from: new Date().toISOString()
    };
    expect(fact.lh_object_uid).toBeDefined();
    expect(fact.rel_type_uid).toBe('1225');
  });

  it('should support optional temporal metadata', () => {
    const fact: Fact = {
      lh_object_uid: '123',
      rel_type_uid: '1225',
      rh_object_uid: '456',
      effective_from: '2024-01-15T10:30:00Z',
      latest_update: '2024-01-15T10:30:00Z',
      created_at: '2024-01-15T10:30:00Z',
      updated_at: '2024-01-15T10:30:00Z'
    };
    expect(fact.effective_from).toBeDefined();
    expect(fact.created_at).toBeDefined();
  });

  it('should support optional fields for aspects', () => {
    const fact: Fact = {
      lh_object_uid: '123',
      rel_type_uid: '5025',
      rh_object_uid: '456',
      uom_uid: '920245',
      uom_name: 'cm',
      full_definition: '10'
    };
    expect(fact.uom_uid).toBe('920245');
  });

  it('should allow minimal fact with only required fields', () => {
    const fact: Fact = {
      lh_object_uid: '123',
      rel_type_uid: '1225',
      rh_object_uid: '456'
    };
    expect(fact.lh_object_uid).toBe('123');
    expect(fact.rel_type_uid).toBe('1225');
    expect(fact.rh_object_uid).toBe('456');
  });

  it('should support fact_uid field', () => {
    const fact: Fact = {
      lh_object_uid: '123',
      rel_type_uid: '1225',
      rh_object_uid: '456',
      fact_uid: '789'
    };
    expect(fact.fact_uid).toBe('789');
  });
});

describe('FactBatchResult Type', () => {
  it('should structure batch submission results', () => {
    const result: FactBatchResult = {
      success: true,
      facts: [],
      summary: {
        totalFacts: 5,
        byRelationType: { 1225: 2, 1727: 3 }
      }
    };
    expect(result.success).toBe(true);
    expect(result.summary.totalFacts).toBe(5);
  });

  it('should support failed batch results', () => {
    const result: FactBatchResult = {
      success: false,
      facts: [],
      summary: {
        totalFacts: 0,
        byRelationType: {}
      }
    };
    expect(result.success).toBe(false);
    expect(result.summary.totalFacts).toBe(0);
  });

  it('should contain array of Fact objects', () => {
    const facts: Fact[] = [
      {
        lh_object_uid: '1',
        rel_type_uid: '1225',
        rh_object_uid: '100'
      },
      {
        lh_object_uid: '2',
        rel_type_uid: '1225',
        rh_object_uid: '100'
      }
    ];

    const result: FactBatchResult = {
      success: true,
      facts: facts,
      summary: {
        totalFacts: 2,
        byRelationType: { 1225: 2 }
      }
    };

    expect(result.facts.length).toBe(2);
    expect(result.facts[0].lh_object_uid).toBe('1');
  });
});
