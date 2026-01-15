# Warp to mainnet's current slot to ensure cloned oracle timestamps are valid
# Without this, the local validator starts at slot 0 with near-zero unix time,
# making all mainnet-cloned oracle enclave keys appear "expired"
solana-test-validator \
--warp-slot 393429232 \
--account CdAPHuaduAH4NmxC8AvCqWuiQ1LduTrawnFBJKBdjPy4 ./token-lottery/setup/oracle11.json \
--account DznDmDUujQFSVjw5QWSQgwwPLMPvBWDdYpcS1m5YgUuw ./token-lottery/setup/oracle10.json \
--account 645bCKGspzjizB1CN5h2A5CThoT2MxVTpFCCHhrBjuHN ./token-lottery/setup/oracle9.json \
--account B6myYsSNLmdbQxwXVhBQZsjbSVLRtoRhYF3hMFeRyftF ./token-lottery/setup/oracle8.json \
--account 48t1JSKsvDkgGHYxNrECg1ejnfmT111sGzwdLEoep7bb ./token-lottery/setup/oracle7.json \
--account 31Uys8oYqNAiRUKR9i24qLaG5ninMFuXckpkfV3FaPDp ./token-lottery/setup/oracle6.json \
--account 5LD5BjwuNN397r4xDubXhhdxX3SSx9wS4ub33J64pjfW ./token-lottery/setup/oracle5.json \
--account 9pPCSotuPGUDgdYUtngMCemNi3KHdWFvwLhqx57KkbXb ./token-lottery/setup/oracle4.json \
--account 5wCwgqgPtFB9jwjZxLVkM717SGaZKmXXpvXYsyLehu69 ./token-lottery/setup/oracle3.json \
--account 5eVyN3Wx88y3d19kvYC9wBhdaZAwNdmKeA3LiXKEm9hH ./token-lottery/setup/oracle2.json \
--account 8ev3ovH86XmD45JU6YhPy6B3ZVZonixLMVGEcw1B6gwC ./token-lottery/setup/oracle1.json \
--account 3Nv1DJdf7163FcB5dFEQGKbw6dUK4HqtwuUcyUf3DWni ./token-lottery/setup/oracle0.json \
--bpf-program metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s ./token-lottery/setup/metadata.so \
--bpf-program SW1TCH7qEPTdLsDHRgPuMQjbQxKdH2aBStViMFnt64f ./token-lottery/setup/switchboard.so \
--account A43DyUGA7s8eXPxqEjJY6EBu1KKbNgfxF8h17VAHn13w ./token-lottery/setup/randomness_queue.json \
--bpf-program SBondMDrcV3K4kxZR1HNVT7osZxAHVHgYXL5Ze1oMUv ./token-lottery/setup/ondemand.so \
--account 7Gs9n5FQMeC9XcEhg281bRZ6VHRrCvqp5Yq1j78HkvNa ./token-lottery/setup/sb_randomness_config.json -r