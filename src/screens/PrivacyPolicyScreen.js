import React, { useCallback } from 'react';

import LegalDocumentView from '../components/LegalDocumentView';
import { DEFAULT_PRIVACY_POLICY } from '../constants/legalDefaults';
import { legalService } from '../services/legalService';

export default function PrivacyPolicyScreen({ navigation }) {
  const fetchPrivacy = useCallback(
    (options) => legalService.getPrivacyPolicy(options),
    []
  );

  return (
    <LegalDocumentView
      navigation={navigation}
      variant="privacy"
      fetcher={fetchPrivacy}
      fallbackDoc={DEFAULT_PRIVACY_POLICY}
    />
  );
}
