#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, symbol_short, Address, Env, Symbol};

/// Storage key prefix for a user's recorded score.
#[contracttype]
pub enum DataKey {
    Score(Address),
}

const REWARD_RATE: Symbol = symbol_short!("RATE");

#[contract]
pub struct PollContract;

#[contractimpl]
impl PollContract {
    /// One-time setup: store the points-to-token conversion rate.
    /// Call this once right after deployment.
    pub fn initialize(env: Env, reward_rate: u32) {
        env.storage().instance().set(&REWARD_RATE, &reward_rate);
    }

    /// Record a user's poll score on-chain. Called after a user
    /// completes the live poll. Returns the token reward they've
    /// earned (score * reward_rate) so the caller can distribute it.
    pub fn submit_score(env: Env, user: Address, score: u32) -> u32 {
        // Require the user themself to have authorized this call,
        // so no one can submit a fake score on someone else's behalf.
        user.require_auth();

        let key = DataKey::Score(user.clone());
        env.storage().persistent().set(&key, &score);

        let rate: u32 = env
            .storage()
            .instance()
            .get(&REWARD_RATE)
            .unwrap_or(1u32);

        score * rate
    }

    /// Read back a user's most recently recorded score.
    pub fn get_score(env: Env, user: Address) -> u32 {
        let key = DataKey::Score(user);
        env.storage().persistent().get(&key).unwrap_or(0u32)
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::testutils::Address as _;

    #[test]
    fn test_submit_and_get_score() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, PollContract);
        let client = PollContractClient::new(&env, &contract_id);

        client.initialize(&1u32);

        let user = Address::generate(&env);
        let reward = client.submit_score(&user, &30u32);
        assert_eq!(reward, 30u32);

        let stored = client.get_score(&user);
        assert_eq!(stored, 30u32);
    }
}
