import { expect, test, type Page } from '@playwright/test';
import { closeAll, deal, newPlayer, openTable } from './helpers';

/* Live chat between two browser contexts (BUILD_PLAN.md §5, Session 10). Desktop: the rail. */

const log = (page: Page) => page.getByRole('log', { name: 'Chat messages' });

test.describe('Chat', () => {
  test('a message and a banter chip from A reach B; B’s unread badge appears and clears', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const alice = await newPlayer(browser, 'Alice');
    const bob = await newPlayer(browser, 'Bob');
    const players = [alice, bob];
    await openTable(players, 'seed=3');
    await deal(players);

    // A typed message.
    await alice.page.getByLabel('Message', { exact: true }).fill('  Evening all  ');
    await expect(alice.page.getByText('189 of 200 characters left')).toBeVisible();
    await alice.page.getByLabel('Message', { exact: true }).press('Enter');
    await expect(log(bob.page).getByText('Evening all', { exact: true })).toBeVisible();
    await expect(log(bob.page).locator('li').last()).toContainText('Alice');
    // Your own note sits on the right.
    await expect(log(alice.page).locator('li[data-own]')).toHaveText('You: Evening all');

    // A banter chip sends at once.
    await alice.page
      .getByRole('group', { name: 'Banter' })
      .getByRole('button', { name: 'Cheers!' })
      .click();
    await expect(log(bob.page).getByText('Cheers!', { exact: true })).toBeVisible();

    // Markup arrives as text.
    await alice.page.getByLabel('Message', { exact: true }).fill('<b>bold</b>');
    await alice.page.getByLabel('Message', { exact: true }).press('Enter');
    await expect(log(bob.page).getByText('<b>bold</b>', { exact: true })).toBeVisible();
    await expect(log(bob.page).locator('b')).toHaveCount(0);

    // Bob folds the chat away; Alice's next message shows as unread.
    await bob.page.getByRole('button', { name: 'Chat', exact: true }).click();
    await expect(log(bob.page)).toBeHidden();
    await expect(bob.page.getByTestId('unread-badge')).toHaveCount(0);
    await alice.page.getByRole('button', { name: 'Ouch' }).click();
    await expect(bob.page.getByTestId('unread-badge')).toHaveText('1');
    await expect(bob.page.getByRole('button', { name: 'Chat, 1 unread' })).toBeVisible();

    // Opening it clears the badge.
    await bob.page.getByRole('button', { name: 'Chat, 1 unread' }).click();
    await expect(log(bob.page).getByText('Ouch', { exact: true })).toBeVisible();
    await expect(bob.page.getByTestId('unread-badge')).toHaveCount(0);

    await closeAll(players);
  });

  test('on a phone, chat lives in the sheet’s Chat tab, with the badge on the sheet button', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const alice = await newPlayer(browser, 'Alice');
    const bob = await newPlayer(browser, 'Bob');
    await bob.page.setViewportSize({ width: 390, height: 844 });
    const players = [alice, bob];
    await openTable(players, 'seed=4');
    await deal(players);

    await alice.page.getByRole('button', { name: 'Well played' }).click();
    await expect(bob.page.getByRole('button', { name: 'Scores and chat, 1 unread' })).toBeVisible();
    await bob.page.getByRole('button', { name: 'Scores and chat, 1 unread' }).click();
    // The Scores tab is open: the Chat tab still carries the count.
    await expect(bob.page.getByRole('tab', { name: 'Chat, 1 unread' })).toBeVisible();
    await bob.page.getByRole('tab', { name: 'Chat, 1 unread' }).click();
    await expect(log(bob.page).getByText('Well played', { exact: true })).toBeVisible();
    await expect(bob.page.getByRole('tab', { name: 'Chat', exact: true })).toBeVisible();
    await bob.page.getByLabel('Message', { exact: true }).fill('Cheers, Alice');
    await bob.page.getByRole('button', { name: 'Send' }).click();
    await expect(log(alice.page).getByText('Cheers, Alice', { exact: true })).toBeVisible();

    await closeAll(players);
  });
});
