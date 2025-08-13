const axios = require('axios');
const qs = require('qs');

module.exports = async function getToken() {
  const payload = qs.stringify({
    grant_type: 'client_credentials',             // This flow doesn't require username/password
     client_id: process.env.SALESFORCE_CLIENT_ID,
    client_secret: process.env.SALESFORCE_CLIENT_SECRET
  });

  try {
    const response = await axios.post(
      'https://orgfarm-c220b39d64-dev-ed.develop.my.salesforce.com/services/oauth2/token', // or 'https://test.salesforce.com' for sandbox
      payload,
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        }
      }
    );

    const { access_token, instance_url } = response.data;

    console.log('✅ OAuth token acquired');
    return {
      token: access_token,
      instanceUrl: instance_url
    };

  } catch (error) {
    console.error('❌ Failed to get Salesforce token');
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    } else {
      console.error(error.message);
    }
    throw new Error('OAuth authentication failed');
  }
};
