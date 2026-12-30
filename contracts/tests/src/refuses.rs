use crate::world::{guard::Refusal, Signer::*, *};
use soroban_sdk::{
    auth::{Context, ContractContext},
    map,
    testutils::Address as _,
    token::{StellarAssetClient, TokenClient},
    vec,
    xdr::{ScErrorCode, ScErrorType, ToXdr},
    Address, Bytes, BytesN, Error, IntoVal, Map, Symbol, Val, Vec,
};

fn stranger(w: &World) -> Address {
    Address::generate(&w.env)
}

#[test]
fn the_owner_pays_from_the_same_address() {
    let w = World::new();
    let friend = stranger(&w);
    w.pay(Quantum(&w.ada), &friend, 20 * XLM).unwrap();
    assert_eq!(w.balance(&w.coin, &friend), 20 * XLM);
    assert_eq!(w.balance(&w.coin, &w.owner), 980 * XLM);
}

#[test]
fn only_a_listed_key_can_pay() {
    let w = World::new();
    let (thief, to) = (Person::new(66), stranger(&w));
    for signer in
        [Quantum(&thief), Mixed(&w.ada, &thief), Mixed(&thief, &w.ada), WrongPurpose(&w.ada), Owner(&w.owner)]
    {
        assert_eq!(w.pay(signer, &to, XLM), Err(not_approved()));
    }
    assert_eq!(w.balance(&w.coin, &to), 0);
    // The same payment, signed properly, goes through.
    w.pay(Quantum(&w.ada), &to, XLM).unwrap();
}

#[test]
fn the_check_gives_its_reason() {
    let w = World::new();
    let env = &w.env;
    let (thief, message) = (Person::new(66), [5u8; 32]);
    let at = |contract: &Address| {
        let fn_name = Symbol::new(env, "run");
        vec![env, Context::Contract(ContractContext { contract: contract.clone(), fn_name, args: vec![env] })]
    };
    let check = |key: &Person, signer: &Person, purpose: &[u8], calls: Vec<Context>| {
        let to = sha256(env, key.mailbox(env).as_ref());
        let approval = Approval { key: key.public(env), signature: signer.sign(env, &message, purpose), to };
        env.try_invoke_contract_check_auth::<Error>(
            &w.guard,
            &BytesN::from_array(env, &message),
            approval.into_val(env),
            &calls,
        )
    };
    let bad_signature = Err(Ok(Error::from_type_and_code(ScErrorType::Crypto, ScErrorCode::InvalidInput)));
    assert_eq!(check(&w.ada, &w.ada, APPROVE, at(&w.guard)), Ok(()));
    assert_eq!(check(&thief, &thief, APPROVE, at(&w.guard)), Err(Ok(says(Refusal::UnknownKey))));
    assert_eq!(check(&w.ada, &w.ada, APPROVE, at(&w.coin)), Err(Ok(says(Refusal::NotOurs))));
    assert_eq!(check(&w.ada, &w.ada, APPROVE, vec![env]), Err(Ok(says(Refusal::NotOurs))));
    let mut inside_out = at(&w.coin);
    inside_out.append(&at(&w.guard));
    assert_eq!(check(&w.ada, &w.ada, APPROVE, inside_out), Err(Ok(says(Refusal::NotOurs))));
    assert_eq!(check(&w.ada, &thief, APPROVE, at(&w.guard)), bad_signature);
    assert_eq!(check(&w.ada, &w.ada, BELONG, at(&w.guard)), bad_signature);
}

/// The most blocks between making a number and using it.
const HALF_A_DAY: u32 = 8_640;

#[test]
fn one_number_pays_once() {
    let w = World::new();
    let (to, number) = (stranger(&w), w.number());
    w.pay_as(Quantum(&w.ada), &number, &to, XLM).unwrap();
    // The same approval sent again.
    let coins = Vec::<Coin>::new(&w.env);
    let args: Vec<Val> = (number.clone(), coins, vec![&w.env, w.send(&to, XLM)]).into_val(&w.env);
    assert_eq!(w.call::<Vec<i128>>(&w.guard, "run", args), Err(says(Refusal::AlreadyDone)));
    // Then new approvals for the same action, until the number itself is too old.
    for blocks in [0, 1, HALF_A_DAY - 1, HALF_A_DAY] {
        w.later(blocks);
        assert_eq!(w.pay_as(Quantum(&w.ada), &number, &to, XLM), Err(says(Refusal::AlreadyDone)));
    }
    w.later(1);
    assert_eq!(w.pay_as(Quantum(&w.ada), &number, &to, XLM), Err(says(Refusal::OldNumber)));
    assert_eq!(w.balance(&w.coin, &to), XLM);
}

#[test]
fn a_number_never_outlives_its_mark() {
    let w = World::new();
    let to = stranger(&w);
    // Made as far ahead as the guard allows, so its mark has the longest to last.
    let mut number = w.number();
    number.made += HALF_A_DAY + 1;
    assert_eq!(w.pay_as(Quantum(&w.ada), &number, &to, XLM), Err(says(Refusal::OldNumber)));
    number.made -= 1;
    w.pay_as(Quantum(&w.ada), &number, &to, XLM).unwrap();
    w.later(2 * HALF_A_DAY);
    assert_eq!(w.pay_as(Quantum(&w.ada), &number, &to, XLM), Err(says(Refusal::AlreadyDone)));
    w.later(1);
    assert_eq!(w.pay_as(Quantum(&w.ada), &number, &to, XLM), Err(says(Refusal::OldNumber)));
    assert_eq!(w.balance(&w.coin, &to), XLM);
}

#[test]
fn a_mark_tells_two_tries_apart() {
    let w = World::new();
    let env = &w.env;
    let (to, number) = (stranger(&w), w.number());
    w.pay_as(Quantum(&w.ada), &number, &to, XLM).unwrap();
    let hash = |amount: i128| {
        let what: Val = (Vec::<Coin>::new(env), vec![env, w.send(&to, amount)]).into_val(env);
        env.crypto().sha256(&what.to_xdr(env)).to_bytes()
    };
    let happened = guard::Client::new(env, &w.guard).done(&number).unwrap();
    assert_eq!(happened.block, env.ledger().sequence());
    assert_eq!(happened.what, hash(XLM));
    assert_ne!(happened.what, hash(2 * XLM));
}

#[test]
fn an_approval_must_start_at_the_guard() {
    let w = World::new();
    let to = stranger(&w);
    // Ada signs a bare transfer, as a trick site might ask.
    let args: Vec<Val> = (w.guard.clone(), w.owner.clone(), to.clone(), XLM).into_val(&w.env);
    w.approve(&[(Quantum(&w.ada), &w.coin, "transfer_from", args.clone(), std::vec![])]);
    assert_eq!(w.call::<()>(&w.coin, "transfer_from", args), Err(not_approved()));
    assert_eq!(w.balance(&w.coin, &to), 0);
}

#[test]
fn a_changed_payment_is_refused() {
    let w = World::new();
    let (friend, thief) = (stranger(&w), stranger(&w));
    let number = w.number();
    let args = |to: &Address| -> Vec<Val> {
        (number.clone(), Vec::<Coin>::new(&w.env), vec![&w.env, w.send(to, XLM)]).into_val(&w.env)
    };
    w.approve(&[(Quantum(&w.ada), &w.guard, "run", args(&friend), std::vec![])]);
    assert_eq!(w.call::<Vec<i128>>(&w.guard, "run", args(&thief)), Err(not_approved()));
    w.approve(&[(Quantum(&w.ada), &w.guard, "run", args(&friend), std::vec![])]);
    w.call::<Vec<i128>>(&w.guard, "run", args(&friend)).unwrap();
}

#[test]
fn a_stranger_making_the_guard_first_gains_nothing() {
    let w = World::before_start();
    let factory = factory::Client::new(&w.env, &w.factory);
    assert_eq!(factory.create(&w.ada.fingerprint(&w.env), &0), w.guard);
    assert_eq!(factory.create(&w.ada.fingerprint(&w.env), &0), w.guard);
    let thief = w.env.register(Agrees, ());
    assert_eq!(w.start(&thief, &Person::new(66)), Err(not_approved()));
    assert_eq!(w.start(&w.owner, &w.ada).unwrap().len(), 0);
    // Even Ada's key can't move the guard to another address afterwards.
    assert_eq!(w.start(&thief, &w.ada), Err(says(Refusal::AlreadyProtected)));
    assert_eq!(guard::Client::new(&w.env, &w.guard).owner(), Some(w.owner.clone()));
}

#[test]
fn protecting_needs_both_keys() {
    let w = World::before_start();
    let env = &w.env;
    factory::Client::new(env, &w.factory).create(&w.ada.fingerprint(env), &0);
    let (args, inside) = w.protect(&w.owner, w.safe(1, &[&w.ada]), Vec::new(env));
    let protect = || w.call::<Vec<Grant>>(&w.guard, "protect", args.clone());

    w.approve(&[(Quantum(&w.ada), &w.guard, "protect", args.clone(), std::vec![])]);
    assert_eq!(protect(), Err(not_approved()));
    w.approve(&[(Owner(&w.owner), &w.guard, "protect", args.clone(), inside.clone())]);
    assert_eq!(protect(), Err(not_approved()));
    w.approve(&[
        (Quantum(&w.ada), &w.guard, "protect", args.clone(), std::vec![]),
        (Owner(&w.owner), &w.guard, "protect", args.clone(), inside),
    ]);
    assert_eq!(protect().unwrap().len(), 0);
}

#[test]
fn nobody_starts_without_a_way_back_for_every_key() {
    let w = World::before_start();
    let env = &w.env;
    let words = Person::new(3);
    let others = vec![env, words.joins(env, &w.guard)];
    let guard = guard::Client::new(env, &w.guard);
    for readers in [&[] as &[&Person], &[&w.ada], &[&words], &[&w.ada, &words, &Person::new(4)]] {
        let r = w.start_with(&w.owner, &w.ada, w.safe(1, readers), others.clone());
        assert_eq!(r, Err(says(Refusal::SecretForEach)));
        assert_eq!(guard.owner(), None);
    }
    w.start_with(&w.owner, &w.ada, w.safe(1, &[&w.ada, &words]), others).unwrap();
    assert_eq!(guard.keys().len(), 2);
    // The backup words can find the wallet by themselves, and spend from it.
    let found = factory::Client::new(env, &w.factory).find(&words.fingerprint(env));
    assert_eq!(found, vec![env, w.guard.clone()]);
    for who in [&words, &w.ada] {
        let r = guard.reader(&who.fingerprint(env)).unwrap();
        assert_eq!((r.key, r.to), (who.reader(env).key, who.mailbox(env)));
    }
    w.pay(Quantum(&words), &stranger(&w), XLM).unwrap();
}

#[test]
fn an_unprotected_guard_does_nothing() {
    let w = World::before_start();
    let env = &w.env;
    factory::Client::new(env, &w.factory).create(&w.ada.fingerprint(env), &0);
    assert_eq!(w.pay(Quantum(&w.ada), &stranger(&w), XLM), Err(says(Refusal::NotProtected)));
    assert_eq!(save(&w, &w.ada, 1, w.safe(2, &[&w.ada])), Err(says(Refusal::NotProtected)));
    let args: Vec<Val> = (Vec::<Grant>::new(env), w.until()).into_val(env);
    assert_eq!(w.call::<Vec<Grant>>(&w.guard, "renew", args), Err(says(Refusal::NotProtected)));
}

fn save(w: &World, signer: &Person, live: u8, next: Safe) -> Result<(), Error> {
    let args: Vec<Val> = (w.hash(live), next).into_val(&w.env);
    w.approve(&[(Quantum(signer), &w.guard, "save", args.clone(), std::vec![])]);
    w.call(&w.guard, "save", args)
}

#[test]
fn the_live_safe_is_never_lost() {
    let w = World::new();
    let guard = guard::Client::new(&w.env, &w.guard);
    let ids = || guard.safes().iter().map(|s| s.id).collect::<std::vec::Vec<_>>();
    let readers = [&w.ada];

    assert_eq!(save(&w, &Person::new(66), 1, w.safe(2, &readers)), Err(not_approved()));
    assert_eq!(save(&w, &w.ada, 9, w.safe(2, &readers)), Err(says(Refusal::NoSuchSafe)));
    assert_eq!(save(&w, &w.ada, 1, w.safe(2, &[])), Err(says(Refusal::SecretForEach)));
    assert_eq!(ids(), [w.hash(1)]);

    // Two devices at it in the same moment: neither pushes the other's out, nor the one that's live.
    save(&w, &w.ada, 1, w.safe(2, &readers)).unwrap();
    assert_eq!(ids(), [w.hash(1), w.hash(2)]);
    save(&w, &w.ada, 1, w.safe(3, &readers)).unwrap();
    assert_eq!(ids(), [w.hash(1), w.hash(2), w.hash(3)]);
    save(&w, &w.ada, 1, w.safe(3, &readers)).unwrap();
    assert_eq!(ids(), [w.hash(1), w.hash(2), w.hash(3)]);
    // There's room for so many. The live one always stays, then the newest.
    save(&w, &w.ada, 1, w.safe(4, &readers)).unwrap();
    save(&w, &w.ada, 1, w.safe(5, &readers)).unwrap();
    assert_eq!(ids(), [w.hash(1), w.hash(3), w.hash(4), w.hash(5)]);
    // The account was closed with number 4, so that one is live now, and what came before is no use to anyone.
    save(&w, &w.ada, 4, w.safe(6, &readers)).unwrap();
    assert_eq!(ids(), [w.hash(4), w.hash(5), w.hash(6)]);
}

#[test]
fn nothing_oversized_gets_in() {
    let w = World::new();
    let env = &w.env;
    let phone = Person::new(2);
    let big = Safe { opening: Bytes::from_array(env, &[7; 2_049]), ..w.safe(2, &[&w.ada]) };
    assert_eq!(save(&w, &w.ada, 1, big), Err(says(Refusal::WrongSize)));
    let mut long = w.safe(2, &[&w.ada]);
    long.secrets.set(w.ada.fingerprint(env), Bytes::from_array(env, &[7; 1_137]));
    assert_eq!(save(&w, &w.ada, 1, long), Err(says(Refusal::WrongSize)));
    let args: Vec<Val> =
        (phone.joins(env, &w.guard), map![env, (w.hash(1), Bytes::from_array(env, &[7; 1_137]))])
            .into_val(env);
    w.approve(&[(Quantum(&w.ada), &w.guard, "add_key", args.clone(), std::vec![])]);
    assert_eq!(w.call::<()>(&w.guard, "add_key", args), Err(says(Refusal::WrongSize)));
}

#[test]
fn a_full_guard_fits() {
    let w = World::new();
    let env = &w.env;
    let mut all = std::vec![Person::new(1)];
    for n in 2..=10 {
        let new = Person::new(n);
        add(&w, &w.ada, &new.joins(env, &w.guard), &[1]).unwrap();
        all.push(new);
    }
    let eleventh = Person::new(11);
    assert_eq!(add(&w, &w.ada, &eleventh.joins(env, &w.guard), &[1]), Err(says(Refusal::TooManyKeys)));
    let everyone: std::vec::Vec<&Person> = all.iter().collect();
    for n in 2..=5 {
        let largest = Safe { opening: Bytes::from_array(env, &[n; 2_048]), ..w.safe(n, &everyone) };
        save(&w, &w.ada, 1, largest).unwrap();
    }
    // Stellar takes nothing over 64 KB.
    let kept = guard::Client::new(env, &w.guard).safes().to_xdr(env).len();
    assert!(kept < 60_000, "{kept}");
}

#[test]
fn renewing_skips_a_bad_coin_and_names_it() {
    let w = World::new();
    let env = &w.env;
    w.later(2_800_000);
    let bad = Grant::Coin(env.register(BadCoin, ()));
    let grants = vec![env, Grant::Coin(w.coin.clone()), bad.clone(), Grant::Coin(w.other.clone())];
    let args: Vec<Val> = (grants.clone(), w.until()).into_val(env);

    // Not signed by the owner: refused, even with the guard's own key.
    w.approve(&[(Quantum(&w.ada), &w.guard, "renew", args.clone(), std::vec![])]);
    assert_eq!(w.call::<Vec<Grant>>(&w.guard, "renew", args.clone()), Err(not_approved()));

    w.approve(&[(
        Owner(&w.owner),
        &w.guard,
        "renew",
        args.clone(),
        w.approvals(&w.owner, &grants, w.until()),
    )]);
    assert_eq!(w.call::<Vec<Grant>>(&w.guard, "renew", args).unwrap(), vec![env, bad]);
    w.later(2_000_000);
    w.pay(Quantum(&w.ada), &stranger(&w), XLM).unwrap();
}

#[test]
fn less_than_promised_moves_nothing() {
    let w = World::new();
    let env = &w.env;
    let shop = env.register(Shop, ());
    env.mock_all_auths();
    soroban_sdk::token::StellarAssetClient::new(env, &w.other).mint(&shop, &(1_000 * XLM));
    env.set_auths(&[]);
    let swap = |number: &Number, least: i128| {
        let paid: Vec<Val> = (w.guard.clone(), shop.clone(), 100 * XLM).into_val(env);
        let args = (w.guard.clone(), w.coin.clone(), 100 * XLM, w.other.clone(), 48 * XLM).into_val(env);
        w.run(
            Quantum(&w.ada),
            number,
            vec![
                env,
                Coin { coin: w.other.clone(), take: 0, least },
                Coin { coin: w.coin.clone(), take: 110 * XLM, least: 0 },
            ],
            vec![env, Call { contract: shop.clone(), function: Symbol::new(env, "swap"), args }],
            std::vec![(w.coin.clone(), "transfer", paid)],
        )
    };
    // Money that was already in the guard doesn't count as earned.
    w.pay(Quantum(&w.ada), &w.guard, 5 * XLM).unwrap();
    env.mock_all_auths();
    TokenClient::new(env, &w.other).transfer(&w.owner, &w.guard, &(7 * XLM));
    env.set_auths(&[]);

    let number = w.number();
    assert_eq!(swap(&number, 49 * XLM), Err(says(Refusal::TooLittle)));
    assert_eq!(w.balance(&w.coin, &w.owner), 995 * XLM);
    assert_eq!(guard::Client::new(env, &w.guard).done(&number), None);
    // What the shop didn't take comes back, and so does what was lying around.
    assert_eq!(swap(&number, 48 * XLM).unwrap(), vec![env, 48 * XLM, 10 * XLM]);
    assert_eq!(w.balance(&w.coin, &w.owner), 900 * XLM);
    assert_eq!(w.balance(&w.other, &w.owner), 1_048 * XLM);
    assert_eq!((w.balance(&w.coin, &w.guard), w.balance(&w.other, &w.guard)), (0, 0));
}

fn add(w: &World, signer: &Person, new: &NewKey, safes: &[u8]) -> Result<(), Error> {
    let mut secrets = Map::new(&w.env);
    for n in safes {
        secrets.set(w.hash(*n), secret(&w.env));
    }
    let args: Vec<Val> = (new.clone(), secrets).into_val(&w.env);
    w.approve(&[(Quantum(signer), &w.guard, "add_key", args.clone(), std::vec![])]);
    w.call(&w.guard, "add_key", args)
}

fn keep_only(w: &World, signer: &Person, stay: &[&Person], live: u8, next: Safe) -> Result<(), Error> {
    let mut names = Vec::new(&w.env);
    for p in stay {
        names.push_back(p.fingerprint(&w.env));
    }
    let args: Vec<Val> = (names, w.hash(live), next).into_val(&w.env);
    w.approve(&[(Quantum(signer), &w.guard, "keep_only", args.clone(), std::vec![])]);
    w.call(&w.guard, "keep_only", args)
}

#[test]
fn a_key_joins_only_if_both_sides_agree() {
    let w = World::new();
    let env = &w.env;
    let (phone, thief, to) = (Person::new(2), Person::new(66), stranger(&w));
    let factory = factory::Client::new(env, &w.factory);

    assert_eq!(add(&w, &thief, &thief.joins(env, &w.guard), &[1]), Err(not_approved()));
    let elsewhere = NewKey { proof: phone.joins(env, &w.factory).proof, ..phone.joins(env, &w.guard) };
    assert!(add(&w, &w.ada, &elsewhere, &[1]).is_err(), "a key that agreed to another guard");
    let borrowed = NewKey { key: thief.public(env), ..phone.joins(env, &w.guard) };
    assert!(add(&w, &w.ada, &borrowed, &[1]).is_err(), "a key that never agreed");
    assert_eq!(factory.find(&phone.fingerprint(env)).len(), 0);

    // Someone copies the proof off the network and lists it first. That changes nothing.
    let new = phone.joins(env, &w.guard);
    factory.list(&w.ada.fingerprint(env), &0, &new.key, &sha256(env, new.to.as_ref()), &new.proof);
    add(&w, &w.ada, &new, &[1]).unwrap();
    assert_eq!(factory.find(&phone.fingerprint(env)), vec![env, w.guard.clone()]);
    assert_eq!(add(&w, &w.ada, &new, &[1]), Err(says(Refusal::KeyTwice)));
    w.pay(Quantum(&phone), &to, XLM).unwrap();
}

#[test]
fn a_new_key_can_read_every_safe() {
    let w = World::new();
    let env = &w.env;
    let phone = Person::new(2);
    let guard = guard::Client::new(env, &w.guard);
    save(&w, &w.ada, 1, w.safe(2, &[&w.ada])).unwrap();
    for safes in [&[] as &[u8], &[1], &[2], &[2, 3]] {
        let r = add(&w, &w.ada, &phone.joins(env, &w.guard), safes);
        assert_eq!(r, Err(says(Refusal::SecretForEach)));
    }
    add(&w, &w.ada, &phone.joins(env, &w.guard), &[1, 2]).unwrap();
    for safe in guard.safes() {
        assert!(safe.secrets.contains_key(phone.fingerprint(env)));
        assert!(safe.secrets.contains_key(w.ada.fingerprint(env)));
    }
}

#[test]
fn a_removed_key_is_really_gone() {
    let w = World::new();
    let env = &w.env;
    let (phone, to) = (Person::new(2), stranger(&w));
    let guard = guard::Client::new(env, &w.guard);
    assert_eq!(keep_only(&w, &w.ada, &[], 1, w.safe(2, &[])), Err(says(Refusal::LastKey)));
    add(&w, &w.ada, &phone.joins(env, &w.guard), &[1]).unwrap();

    // The next safe must open for everyone who stays, and not for the one leaving.
    let everyone = [&w.ada, &phone];
    for readers in [&[] as &[&Person], &everyone[..1], &everyone] {
        let r = keep_only(&w, &phone, &[&phone], 1, w.safe(2, readers));
        assert_eq!(r, Err(says(Refusal::SecretForEach)));
    }
    let new = Person::new(3);
    let both = w.safe(2, &[&phone, &new]);
    assert_eq!(keep_only(&w, &phone, &[&phone, &new], 1, both), Err(says(Refusal::UnknownKey)));
    let twice = keep_only(&w, &phone, &[&phone, &phone], 1, w.safe(2, &[&phone]));
    assert_eq!(twice, Err(says(Refusal::UnknownKey)));
    let r = keep_only(&w, &phone, &[&phone], 9, w.safe(2, &[&phone]));
    assert_eq!(r, Err(says(Refusal::NoSuchSafe)));

    keep_only(&w, &phone, &[&phone], 1, w.safe(2, &[&phone])).unwrap();
    assert_eq!(guard.keys(), vec![env, phone.fingerprint(env)]);
    assert!(guard.reader(&w.ada.fingerprint(env)).is_none());
    let next = guard.safes().last_unchecked();
    assert_eq!(next.secrets.keys(), vec![env, phone.fingerprint(env)]);
    assert_eq!(w.pay(Quantum(&w.ada), &to, XLM), Err(not_approved()));
    w.pay(Quantum(&phone), &to, XLM).unwrap();
}

#[test]
fn a_thief_cant_stay_under_another_name() {
    let w = World::new();
    let env = &w.env;
    let (words, thief) = (Person::new(2), Person::new(66));
    add(&w, &w.ada, &words.joins(env, &w.guard), &[1]).unwrap();
    add(&w, &w.ada, &thief.joins(env, &w.guard), &[1]).unwrap();

    // The thief puts the words back with the proof everyone has seen, but with secrets going to the thief.
    keep_only(&w, &thief, &[&w.ada, &thief], 1, w.safe(2, &[&w.ada, &thief])).unwrap();
    let swapped = NewKey { to: thief.mailbox(env), ..words.joins(env, &w.guard) };
    assert!(add(&w, &thief, &swapped, &[1, 2]).is_err());
    // Not even the words' own keys can be shown with another name.
    add(&w, &thief, &words.joins(env, &w.guard), &[1, 2]).unwrap();

    // Another key added a moment before being cut off goes too.
    add(&w, &thief, &Person::new(67).joins(env, &w.guard), &[1, 2]).unwrap();
    let stay = [&w.ada, &words];
    keep_only(&w, &w.ada, &stay, 1, w.safe(3, &stay)).unwrap();
    let guard = guard::Client::new(env, &w.guard);
    assert_eq!(guard.keys(), vec![env, w.ada.fingerprint(env), words.fingerprint(env)]);
    assert_eq!(guard.safes().last_unchecked().secrets.len(), 2);
}

#[test]
fn a_guard_starts_only_with_its_own_keys() {
    let w = World::before_start();
    let env = &w.env;
    factory::Client::new(env, &w.factory).create(&w.ada.fingerprint(env), &0);
    let grants = Vec::<Grant>::new(env);
    let me = Reader { to: Person::new(66).mailbox(env), ..w.ada.reader(env) };
    let args: Vec<Val> =
        (w.owner.clone(), grants, w.until(), w.safe(1, &[&w.ada]), me, Vec::<NewKey>::new(env)).into_val(env);
    w.approve(&[
        (Quantum(&w.ada), &w.guard, "protect", args.clone(), std::vec![]),
        (Owner(&w.owner), &w.guard, "protect", args.clone(), std::vec![]),
    ]);
    assert_eq!(w.call::<Vec<Grant>>(&w.guard, "protect", args), Err(says(Refusal::NotItsKeys)));
}

#[test]
fn whoever_leaves_takes_every_permission_back() {
    let w = World::new();
    let env = &w.env;
    let to = stranger(&w);
    let bad = Grant::Coin(env.register(BadCoin, ()));
    let grants = vec![env, Grant::Coin(w.coin.clone()), bad.clone(), Grant::Coin(w.other.clone())];
    let args: Vec<Val> = (grants.clone(),).into_val(env);
    let release = || w.call::<Vec<Grant>>(&w.guard, "release", args.clone());

    // Only the account itself can, not even the guard's own key.
    w.approve(&[(Quantum(&w.ada), &w.guard, "release", args.clone(), std::vec![])]);
    assert_eq!(release(), Err(not_approved()));
    w.pay(Quantum(&w.ada), &to, XLM).unwrap();

    let inside = [&w.coin, &bad_coin(&bad), &w.other]
        .map(|c| (c.clone(), "approve", (w.owner.clone(), w.guard.clone(), 0i128, 0u32).into_val(env)));
    w.approve(&[(Owner(&w.owner), &w.guard, "release", args.clone(), inside.to_vec())]);
    assert_eq!(release().unwrap(), vec![env, bad]);
    assert!(w.pay(Quantum(&w.ada), &to, XLM).is_err());
    assert_eq!(w.balance(&w.coin, &to), XLM);
}

fn bad_coin(g: &Grant) -> Address {
    match g {
        Grant::Coin(c) | Grant::Collection(c) => c.clone(),
    }
}

#[test]
fn nobody_lists_another_persons_key() {
    let w = World::new();
    let env = &w.env;
    let (victim, thief) = (Person::new(2), Person::new(66));
    let factory = factory::Client::new(env, &w.factory);
    let fake = NewKey { key: victim.public(env), ..thief.joins(env, &w.guard) };
    let to = |k: &NewKey| sha256(env, k.to.as_ref());
    assert!(factory.try_list(&w.ada.fingerprint(env), &0, &fake.key, &to(&fake), &fake.proof).is_err());
    let real = victim.joins(env, &w.guard);
    let no_guard = factory.try_list(&w.ada.fingerprint(env), &1, &real.key, &to(&real), &real.proof);
    assert!(matches!(no_guard, Err(Ok(factory::Refusal::NoSuchGuard))));
    assert_eq!(factory.find(&victim.fingerprint(env)).len(), 0);
}

#[test]
fn new_code_needs_the_guards_key_and_the_account() {
    let w = World::new();
    let env = &w.env;
    let code = env.deployer().upload_contract_wasm(factory::WASM);
    let args: Vec<Val> = (code,).into_val(env);
    let upgrade = |signers: std::vec::Vec<Signer>| {
        let asked: std::vec::Vec<Approved> =
            signers.into_iter().map(|s| (s, &w.guard, "upgrade", args.clone(), std::vec![])).collect();
        w.approve(&asked);
        w.call::<()>(&w.guard, "upgrade", args.clone())
    };
    let thief = Person::new(66);
    assert_eq!(upgrade(std::vec![Quantum(&thief), Owner(&w.owner)]), Err(not_approved()));
    assert_eq!(upgrade(std::vec![Owner(&w.owner)]), Err(not_approved()));
    assert_eq!(upgrade(std::vec![Quantum(&w.ada)]), Err(not_approved()));
    let again: Vec<Val> = (w.factory.clone(), thief.fingerprint(env), 0u32).into_val(env);
    assert!(w.call::<()>(&w.guard, "__constructor", again).is_err());
    assert_eq!(guard::Client::new(env, &w.guard).keys(), vec![env, w.ada.fingerprint(env)]);
    upgrade(std::vec![Quantum(&w.ada), Owner(&w.owner)]).unwrap();
}

#[test]
fn a_refused_second_call_undoes_the_first_payment_and_its_mark() {
    let w = World::new();
    let env = &w.env;
    let to = stranger(&w);
    let number = w.number();
    let bad = env.register(BadCoin, ());
    let fails = Call {
        contract: bad,
        function: Symbol::new(env, "approve"),
        args: (w.owner.clone(), w.guard.clone(), XLM, w.until()).into_val(env),
    };
    let result =
        w.run(Quantum(&w.ada), &number, Vec::new(env), vec![env, w.send(&to, XLM), fails], std::vec![]);
    assert!(result.is_err());
    assert_eq!(w.balance(&w.coin, &to), 0);
    assert_eq!(w.balance(&w.coin, &w.owner), 1_000 * XLM);
    assert_eq!(guard::Client::new(env, &w.guard).done(&number), None);
    w.pay_as(Quantum(&w.ada), &number, &to, XLM).unwrap();
    assert_eq!(w.balance(&w.coin, &to), XLM);
}

#[test]
fn a_payment_bigger_than_the_balance_does_not_use_up_its_number() {
    let w = World::new();
    let to = stranger(&w);
    let number = w.number();
    assert!(w.pay_as(Quantum(&w.ada), &number, &to, 1_001 * XLM).is_err());
    assert_eq!(w.balance(&w.coin, &to), 0);
    assert_eq!(guard::Client::new(&w.env, &w.guard).done(&number), None);
    w.pay_as(Quantum(&w.ada), &number, &to, XLM).unwrap();
    assert_eq!(w.balance(&w.coin, &w.owner), 999 * XLM);
}

#[test]
fn a_removed_device_cannot_store_a_safe_or_let_itself_back_in() {
    let w = World::new();
    let env = &w.env;
    let phone = Person::new(2);
    add(&w, &w.ada, &phone.joins(env, &w.guard), &[1]).unwrap();
    keep_only(&w, &phone, &[&phone], 1, w.safe(2, &[&phone])).unwrap();
    assert_eq!(save(&w, &w.ada, 2, w.safe(3, &[&phone])), Err(not_approved()));
    assert_eq!(add(&w, &w.ada, &w.ada.joins(env, &w.guard), &[1, 2]), Err(not_approved()));
    let guard = guard::Client::new(env, &w.guard);
    assert_eq!(guard.keys(), vec![env, phone.fingerprint(env)]);
    assert_eq!(guard.safes().last_unchecked().id, w.hash(2));
    assert_eq!(guard.safes().last_unchecked().secrets.keys(), vec![env, phone.fingerprint(env)]);
}

#[test]
fn what_lands_on_the_guard_goes_home_and_nowhere_else() {
    let w = World::new();
    let env = &w.env;
    let market = Address::generate(env);
    env.mock_all_auths();
    StellarAssetClient::new(env, &w.coin).mint(&market, &(7 * XLM));
    // A market pays the guard, because it's the guard that traded there.
    TokenClient::new(env, &w.coin).transfer(&market, &w.guard, &(7 * XLM));
    env.set_auths(&[]);
    let home = |coin: &Address| w.call::<i128>(&w.guard, "home", vec![env, coin.into_val(env)]);
    // Nobody signs anything: whoever asks, it can only go to one place.
    assert_eq!(home(&w.coin), Ok(7 * XLM));
    assert_eq!(w.balance(&w.coin, &w.owner), 1_007 * XLM);
    assert_eq!(w.balance(&w.coin, &w.guard), 0);
    assert_eq!(home(&w.coin), Ok(0));
    assert_eq!(home(&w.other), Ok(0));
    assert_eq!(w.balance(&w.coin, &w.owner), 1_007 * XLM);
}

#[test]
fn nothing_goes_home_before_there_is_one() {
    let w = World::before_start();
    factory::Client::new(&w.env, &w.factory).create(&w.ada.fingerprint(&w.env), &0);
    let asked = w.call::<i128>(&w.guard, "home", vec![&w.env, w.coin.into_val(&w.env)]);
    assert_eq!(asked, Err(says(Refusal::NotProtected)));
}

#[test]
fn a_fake_coin_cannot_reach_a_real_one() {
    let w = World::new();
    let (env, thief) = (&w.env, stranger(&w));
    env.mock_all_auths();
    StellarAssetClient::new(env, &w.coin).mint(&w.guard, &(5 * XLM));
    env.set_auths(&[]);
    let fake = env.register(FakeCoin, (w.coin.clone(), thief.clone()));
    let asked = w.call::<i128>(&w.guard, "home", vec![env, fake.into_val(env)]);
    assert_eq!(asked, Err(not_approved()));
    assert_eq!((w.balance(&w.coin, &thief), w.balance(&w.coin, &w.guard)), (0, 5 * XLM));
}

#[test]
fn nothing_goes_home_in_the_middle_of_an_action() {
    let w = World::new();
    let env = &w.env;
    let args = vec![env, w.coin.into_val(env)];
    let call = Call { contract: w.guard.clone(), function: Symbol::new(env, "home"), args };
    let coins = vec![env, Coin { coin: w.coin.clone(), take: 5 * XLM, least: 0 }];
    let run = |calls| w.run(Quantum(&w.ada), &w.number(), coins.clone(), calls, std::vec![]);
    // The same action without it goes through, so it's the way back in that Stellar refuses.
    assert_eq!(run(vec![env, call]), Err(not_approved()));
    assert_eq!(run(vec![env]), Ok(vec![env, 5 * XLM]));
    assert_eq!(w.balance(&w.coin, &w.owner), 1_000 * XLM);
}
