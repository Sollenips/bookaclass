# Stripe Sandbox

Open Account settings in the administrator dashboard and check the Stripe connection.
The test panel demonstrates a EUR 50 enrollment. The first-enrollment checkbox
selects a simulation and does not determine a real student's eligibility.

| Scenario | Student pays | School share | Platform share before Stripe fees |
| --- | ---: | ---: | ---: |
| First enrollment | 47.50 | 42.50 | 5.00 |
| Subsequent enrollment | 50.00 | 42.50 | 7.50 |

Use the test checkout with Stripe test card 4242 4242 4242 4242 and a future expiry.
The webhook validates Stripe signatures and updates the isolated test payment record.
Connect transfers require an activated test connected account. The plain test checkout
does not transfer funds. Never use live keys in these functions.

Production enrollment still requires server-side pricing, eligibility rules,
concurrency control, connected school accounts, refunds, and accounting integration.
Stripe payment receipts and Greek fiscal documents are separate.
