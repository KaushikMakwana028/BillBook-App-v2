import React, { useCallback } from 'react';

import LegalDocumentView from '../components/LegalDocumentView';
import { DEFAULT_TERMS_CONDITIONS } from '../constants/legalDefaults';
import { legalService } from '../services/legalService';

export default function TermsConditionsScreen({ navigation }) {
  const fetchTerms = useCallback(
    (options) => legalService.getTermsConditions(options),
    []
  );

  return (
    <LegalDocumentView
      navigation={navigation}
      variant="terms"
      fetcher={fetchTerms}
      fallbackDoc={DEFAULT_TERMS_CONDITIONS}
    />
  );
}
