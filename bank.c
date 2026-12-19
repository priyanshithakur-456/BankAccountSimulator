
#include <stdio.h>
#include <time.h>

// Structure for Customer Account
struct Account
{
    int accountNumber;
    char name[50];
    double balance;
};

// Clear extra input from keyboard
void clearInputBuffer()
{
    int ch;

    while ((ch = getchar()) != '\n' && ch != EOF)
    {
    }
}

// Save account details in file
int saveAccount(struct Account *account)
{
    FILE *fp;

    fp = fopen("account.txt", "w");

    if (fp == NULL)
    {
        return 0;
    }

    int result = fprintf(fp, "%d %s %.2f\n",
                         account->accountNumber,
                         account->name,
                         account->balance);

    if (fclose(fp) != 0)
    {
        return 0;
    }

    return result >= 0;
}

// Save transaction with date and time
int addTransaction(struct Account *account,
                   const char *type, double amount)
{
    FILE *fp;
    time_t now;
    struct tm *t;
    char dateTime[30];

    now = time(NULL);
    t = localtime(&now);

    if (t == NULL)
    {
        return 0;
    }

    if (strftime(dateTime, sizeof(dateTime),
                 "%d-%m-%Y %H:%M:%S", t) == 0)
    {
        return 0;
    }

    fp = fopen("transactions.txt", "a");

    if (fp == NULL)
    {
        return 0;
    }

    int result = fprintf(fp,
        "%s | Account: %d | Name: %s | %s: Rs. %.2f | Balance: Rs. %.2f\n",
        dateTime,
        account->accountNumber,
        account->name,
        type,
        amount,
        account->balance);

    if (fclose(fp) != 0)
    {
        return 0;
    }

    return result >= 0;
}

// Main Function
int main()
{
    int choice;
    double amount;

    FILE *fp;
    char line[250];

    struct Account account;

    // Load existing account
    fp = fopen("account.txt", "r");

    if (fp != NULL)
    {
        if (fscanf(fp, "%d %49s %lf",
                   &account.accountNumber,
                   account.name,
                   &account.balance) != 3)
        {
            printf("Account file is invalid!\n");
            fclose(fp);
            return 1;
        }

        fclose(fp);

        printf("\nWelcome Back, %s!\n", account.name);
    }
    else
    {
        // Create New Account
        printf("===== CREATE BANK ACCOUNT =====\n");

        printf("Enter Account Number: ");

        if (scanf("%d", &account.accountNumber) != 1)
        {
            printf("Invalid Account Number!\n");
            return 1;
        }

        clearInputBuffer();

        printf("Enter Customer Name (one word): ");

        if (scanf("%49s", account.name) != 1)
        {
            printf("Invalid Name!\n");
            return 1;
        }

        clearInputBuffer();

        account.balance = 0.0;

        if (!saveAccount(&account))
        {
            printf("Account could not be saved!\n");
            return 1;
        }

        printf("\nAccount Created Successfully!\n");
    }

    // Bank Menu
    do
    {
        printf("\n================================\n");
        printf("      BANK ACCOUNT SIMULATOR    \n");
        printf("================================\n");

        printf("1. Deposit Money\n");
        printf("2. Withdraw Money\n");
        printf("3. Check Balance\n");
        printf("4. Transaction History\n");
        printf("5. Exit\n");

        printf("\nEnter Your Choice: ");

        if (scanf("%d", &choice) != 1)
        {
            printf("Invalid Input! Enter a number.\n");
            clearInputBuffer();
            continue;
        }

        clearInputBuffer();

        switch (choice)
        {
            // Deposit Money
            case 1:

                printf("Enter Deposit Amount: Rs. ");

                if (scanf("%lf", &amount) != 1)
                {
                    printf("Invalid Amount!\n");
                    clearInputBuffer();
                    break;
                }

                clearInputBuffer();

                if (amount <= 0)
                {
                    printf("Amount must be positive!\n");
                }
                else
                {
                    account.balance += amount;

                    if (!saveAccount(&account))
                    {
                        account.balance -= amount;
                        printf("Balance could not be saved!\n");
                        break;
                    }

                    if (!addTransaction(&account,
                                        "Deposit", amount))
                    {
                        printf("Warning: Transaction history not saved!\n");
                    }

                    printf("\nDeposit Successful!\n");
                    printf("Current Balance: Rs. %.2f\n",
                           account.balance);
                }

                break;

            // Withdraw Money
            case 2:

                printf("Enter Withdrawal Amount: Rs. ");

                if (scanf("%lf", &amount) != 1)
                {
                    printf("Invalid Amount!\n");
                    clearInputBuffer();
                    break;
                }

                clearInputBuffer();

                if (amount <= 0)
                {
                    printf("Amount must be positive!\n");
                }
                else if (amount > account.balance)
                {
                    printf("Insufficient Balance!\n");
                }
                else
                {
                    account.balance -= amount;

                    if (!saveAccount(&account))
                    {
                        account.balance += amount;
                        printf("Balance could not be saved!\n");
                        break;
                    }

                    if (!addTransaction(&account,
                                        "Withdraw", amount))
                    {
                        printf("Warning: Transaction history not saved!\n");
                    }

                    printf("\nWithdrawal Successful!\n");
                    printf("Remaining Balance: Rs. %.2f\n",
                           account.balance);
                }

                break;

            // Check Balance
            case 3:

                printf("\n===== ACCOUNT DETAILS =====\n");

                printf("Account Number: %d\n",
                       account.accountNumber);

                printf("Customer Name: %s\n",
                       account.name);

                printf("Current Balance: Rs. %.2f\n",
                       account.balance);

                break;

            // Transaction History
            case 4:

                fp = fopen("transactions.txt", "r");

                if (fp == NULL)
                {
                    printf("\nNo Transaction History Found!\n");
                }
                else
                {
                    printf("\n===== TRANSACTION HISTORY =====\n");

                    while (fgets(line, sizeof(line), fp) != NULL)
                    {
                        printf("%s", line);
                    }

                    fclose(fp);
                }

                break;

            // Exit
            case 5:

                printf("\nThank You, %s!\n", account.name);
                printf("Visit Again!\n");

                break;

            default:

                printf("Invalid Choice! Please Try Again.\n");
        }

    } while (choice != 5);

    return 0;
}
